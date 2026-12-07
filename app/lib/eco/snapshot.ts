// Seeker Ecosystem data: one full read of the SKR staking vault plus the dApp Store Guardian votes, kept in
// 15-minute snapshots. Each snapshot is stored in Next's data cache (free on Vercel, shared by all server
// instances), so a visitor reads the cached answer and Helius sees at most one scan every 15 minutes.
// Activity is the difference between two snapshots, so it only covers what happened since the oldest snapshot
// we still hold. The page shows that start time.
import { unstable_cache } from "next/cache";
import { address } from "@solana/kit";
import { getPrimarySkrDomain, getSkrDomains } from "@solana-mobile/skr-domain";
import { withKitRpc } from "../serverRpc";
import { ttlCached } from "../ttlCache";
import {
  FLOW_MIN_SKR,
  GUARDIANS_PROGRAM,
  SKR_MINT,
  STAKE_CONFIG,
  STAKE_VAULT,
  STAKING_PROGRAM,
  USER_STAKE_SIZE,
  USER_STAKE_SLICE,
} from "./constants";
import {
  compactPositions,
  decodeGuardianTx,
  decodeStakeConfig,
  decodeStakingEvents,
  diffPositions,
  guardianAppName,
  parseUserStakeSlice,
  summarizeVault,
  type CompactPositions,
  type FlowEvent,
  type GuardianEvent,
  type Position,
  type VaultSummary,
} from "./decode";
import { getTx, pool, rpc, type SigInfo } from "./rpc";

export const BUCKET_MS = 15 * 60_000;
const LOOKBACK = 8; // snapshots (2 hours) we look back to find the previous one
const FLOW_KEEP_S = 2 * 86_400;
const GUARDIAN_KEEP_S = 2 * 86_400;
const MAX_RECEIPTS = 6;
const MAX_EXIT_RECEIPTS = 12;
const MAX_NAMES = 18;
const NAME_TTL_S = 24 * 3600;

export interface FlowRow extends FlowEvent {
  /** "event" = decoded from the transaction itself; "scan" = seen as a change between two scans. */
  source: "event" | "scan" | "queue";
}

export interface EcoState {
  bucket: number;
  at: number;
  vault: Omit<VaultSummary, "peopleStakes">;
  flow: FlowRow[];
  flowSince: number;
  exitReceipts: Record<string, string>;
  guardian: { events: GuardianEvent[]; newestSig: string | null; since: number; apps: Record<string, string | null> };
  names: Record<string, { n: string | null; t: number }>;
}

const nowS = () => Math.floor(Date.now() / 1000);
export const currentBucket = () => Math.floor(Date.now() / BUCKET_MS);

async function readVault() {
  const [cfg, vault, supply, scan] = await Promise.all([
    rpc<{ value: { data: [string, string] } | null }>("getAccountInfo", [STAKE_CONFIG, { encoding: "base64", commitment: "finalized" }]),
    rpc<{ value: { amount: string } }>("getTokenAccountBalance", [STAKE_VAULT, { commitment: "finalized" }]),
    rpc<{ value: { amount: string } }>("getTokenSupply", [SKR_MINT, { commitment: "finalized" }]).catch(() => null),
    rpc<{ pubkey: string; account: { data: [string, string] } }[]>(
      "getProgramAccounts",
      [STAKING_PROGRAM, { encoding: "base64", commitment: "finalized", filters: [{ dataSize: USER_STAKE_SIZE }], dataSlice: USER_STAKE_SLICE }],
      { publicFallback: false },
    ),
  ]);
  if (!cfg?.value) throw new Error("StakeConfig was not returned");
  const config = decodeStakeConfig(Buffer.from(cfg.value.data[0], "base64"));
  const positions = scan.map((a) => parseUserStakeSlice(a.pubkey, a.account.data[0])).filter((p): p is Position => !!p);
  return { config, positions, vaultRaw: BigInt(vault.value.amount), supplyRaw: supply ? BigInt(supply.value.amount) : null };
}

/** Finds the transaction behind a change on one position, decoded from the program's own events. */
async function receiptsFor(position: string, from: number, to: number): Promise<FlowEvent[]> {
  const sigs = await rpc<SigInfo[]>("getSignaturesForAddress", [position, { limit: 6, commitment: "finalized" }]);
  const inWindow = sigs.filter((s) => !s.err && s.blockTime && s.blockTime > from - 60 && s.blockTime <= to + 60).slice(0, 3);
  const txs = await pool(inWindow, 3, (s) => getTx<Parameters<typeof decodeStakingEvents>[0]>(s.signature).catch(() => null));
  return txs.flatMap((tx) => (tx ? decodeStakingEvents(tx) : [])).filter((e) => e.position === position);
}

async function exitReceipt(position: string, startedAt: number): Promise<string | null> {
  const sigs = await rpc<SigInfo[]>("getSignaturesForAddress", [position, { limit: 6, commitment: "finalized" }]);
  const hit = sigs.find((s) => !s.err && s.blockTime && Math.abs(s.blockTime - startedAt) <= 5);
  return hit?.signature ?? null;
}

async function updateGuardians(prev: EcoState["guardian"] | null): Promise<EcoState["guardian"]> {
  const opts: Record<string, unknown> = { limit: prev?.newestSig ? 200 : 150, commitment: "finalized" };
  if (prev?.newestSig) opts.until = prev.newestSig;
  const sigs = (await rpc<SigInfo[]>("getSignaturesForAddress", [GUARDIANS_PROGRAM, opts])).filter((s) => !s.err);
  const fresh = sigs.slice(0, 90);
  const txs = await pool(fresh, 3, (s) => getTx<Parameters<typeof decodeGuardianTx>[0]>(s.signature).catch(() => null));
  const decoded = txs.flatMap((tx) => (tx ? decodeGuardianTx(tx) : []));
  const cutoff = nowS() - GUARDIAN_KEEP_S;
  const seen = new Set<string>();
  const events = [...decoded, ...(prev?.events || [])]
    .filter((e) => e.at >= cutoff)
    .filter((e) => {
      const k = `${e.sig}:${e.kind}:${e.guardian || ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 800);
  const apps = { ...(prev?.apps || {}) };
  const missing = [...new Set(events.map((e) => e.app))].filter((a) => a && !(a in apps)).slice(0, 100);
  if (missing.length) {
    await new Promise((r) => setTimeout(r, 800)); // let the rate limit settle after the transaction reads
    const res = await rpc<{ value: ({ data: [string, string] } | null)[] }>("getMultipleAccounts", [missing, { encoding: "base64" }]).catch(() => null);
    // On a failed read we leave names out, so the next snapshot tries again.
    if (res?.value) {
      missing.forEach((a, i) => {
        const v = res.value[i];
        apps[a] = v ? guardianAppName(Buffer.from(v.data[0], "base64")) : null;
      });
    }
  }
  const covered = fresh.length < sigs.length || (!prev && sigs.length >= 150);
  return {
    events,
    newestSig: sigs[0]?.signature ?? prev?.newestSig ?? null,
    since: !prev ? (events.at(-1)?.at ?? nowS()) : covered ? Math.max(prev.since, events.at(-1)?.at ?? prev.since) : prev.since,
    apps,
  };
}

async function primaryName(wallet: string): Promise<string | null> {
  // Same rule as the resolver: the primary name if one is set, otherwise the first .skr name the wallet owns.
  return withKitRpc(async (r) => {
    const primary = await getPrimarySkrDomain(r, address(wallet));
    if (primary) return primary;
    const all = await getSkrDomains(r, address(wallet));
    return all[0] ?? null;
  });
}

async function buildState(bucket: number): Promise<{ state: EcoState; positions: CompactPositions; peopleStakes: number[] } | null> {
  if (bucket !== currentBucket()) return null; // never invent a past snapshot
  const t = nowS();
  const scan = await readVault();
  const summary = summarizeVault({ ...scan, now: t });
  const { peopleStakes, ...vault } = summary;
  const compact = compactPositions(scan.positions, scan.config.sharePriceRaw);

  let prev: EcoState | null = null;
  let prevPositions: CompactPositions | null = null;
  for (let b = bucket - 1; b >= bucket - LOOKBACK && !prev; b--) {
    const s = await readState(b);
    if (s) {
      prev = s;
      prevPositions = await readPositions(b);
    }
  }

  // Activity: changes since the previous snapshot, made exact from the transactions where we can afford it.
  const rows: FlowRow[] = [];
  if (prev && prevPositions) {
    const moves = diffPositions(prevPositions, scan.positions, scan.config.sharePriceRaw);
    const decoded = await pool(moves.slice(0, MAX_RECEIPTS), 3, (m) => receiptsFor(m.position, prev!.at, t).catch(() => [] as FlowEvent[]));
    moves.forEach((m, i) => {
      const exact = (decoded[i] || []).filter((e) => e.amount >= FLOW_MIN_SKR);
      if (exact.length) rows.push(...exact.map((e) => ({ ...e, source: "event" as const })));
      else rows.push({ ...m, sig: "", at: t, source: "scan" });
    });
  }
  const cutoff = t - FLOW_KEEP_S;
  const seen = new Set<string>();
  const flow = [...rows, ...(prev?.flow || [])]
    .filter((r) => r.at >= cutoff)
    .filter((r) => {
      const k = r.sig ? `${r.sig}:${r.kind}:${r.position}` : `${r.position}:${r.kind}:${r.at}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.at - a.at)
    .slice(0, 400);

  // Receipts for exits seen in the queue (amount and start time come from the account itself).
  const exitReceipts: Record<string, string> = {};
  for (const [k, v] of Object.entries(prev?.exitReceipts || {})) exitReceipts[k] = v;
  const needReceipt = vault.exits.filter((e) => !(`${e.position}:${e.startedAt}` in exitReceipts)).sort((a, b) => b.amount - a.amount).slice(0, MAX_EXIT_RECEIPTS);
  const found = await pool(needReceipt, 2, (e) => exitReceipt(e.position, e.startedAt).catch(() => null));
  needReceipt.forEach((e, i) => {
    if (found[i]) exitReceipts[`${e.position}:${e.startedAt}`] = found[i]!;
  });
  const liveKeys = new Set(vault.exits.map((e) => `${e.position}:${e.startedAt}`));
  for (const k of Object.keys(exitReceipts)) if (!liveKeys.has(k)) delete exitReceipts[k];

  const guardian = await updateGuardians(prev?.guardian ?? null).catch(() => prev?.guardian ?? { events: [], newestSig: null, since: t, apps: {} });

  // .skr names for the wallets on screen, via the official primary-name lookup, refreshed once a day.
  const names: EcoState["names"] = {};
  for (const [w, v] of Object.entries(prev?.names || {})) if (t - v.t < NAME_TTL_S) names[w] = v;
  const want = [
    ...vault.leaderboard.slice(0, 10).map((s) => s.wallet),
    ...flow.slice(0, 10).map((r) => r.wallet),
    ...vault.queue.slice(0, 6).map((q) => q.wallet),
    ...vault.leaderboard.slice(10, 25).map((s) => s.wallet),
    ...flow.slice(10, 30).map((r) => r.wallet),
    ...vault.exits.slice(0, 20).map((e) => e.wallet),
    ...vault.queue.map((q) => q.wallet),
  ];
  const lookup = [...new Set(want)].filter((w) => !(w in names)).slice(0, MAX_NAMES);
  await new Promise((r) => setTimeout(r, 1000));
  const got = await pool(lookup, 1, (w) =>
    primaryName(w).then(
      (n) => ({ ok: true, n }),
      (e) => {
        if (process.env.ECO_DEBUG) console.error("eco name", String((e as Error)?.message || e).slice(0, 80));
        return { ok: false, n: null };
      },
    ),
  );
  lookup.forEach((w, i) => {
    if (got[i].ok) names[w] = { n: got[i].n, t };
  });

  const state: EcoState = { bucket, at: t, vault, flow, flowSince: prev ? prev.flowSince : t, exitReceipts, guardian, names };
  return { state, positions: compact, peopleStakes };
}

// Built once per bucket, then read from the data cache. The three parts are cached under separate keys so a
// large part failing the cache size limit does not lose the rest.
const built = new Map<number, Promise<Awaited<ReturnType<typeof buildState>>>>();
function buildOnce(bucket: number) {
  let p = built.get(bucket);
  if (!p) {
    p = buildState(bucket);
    built.set(bucket, p);
    p.catch(() => built.delete(bucket));
    for (const k of built.keys()) if (k < bucket - 1) built.delete(k);
  }
  return p;
}

function readState(bucket: number): Promise<EcoState | null> {
  return unstable_cache(async () => (await buildOnce(bucket))?.state ?? null, ["eco-state-v5", String(bucket)], { revalidate: false, tags: ["eco"] })();
}
function readPositions(bucket: number): Promise<CompactPositions | null> {
  return unstable_cache(async () => (await buildOnce(bucket))?.positions ?? null, ["eco-pos-v5", String(bucket)], { revalidate: false, tags: ["eco"] })();
}
function readPeople(bucket: number): Promise<number[] | null> {
  return unstable_cache(async () => (await buildOnce(bucket))?.peopleStakes ?? null, ["eco-people-v5", String(bucket)], { revalidate: false, tags: ["eco"] })();
}

/** The newest snapshot we can serve: this bucket's, or the last good one if this bucket's read failed. */
export function latestState(): Promise<{ state: EcoState; stale: boolean }> {
  return ttlCached("eco:latest", 30_000, async () => {
    const b = currentBucket();
    try {
      const s = await readState(b);
      if (s) return { state: s, stale: false };
    } catch {
      // fall through to an older snapshot
    }
    for (let x = b - 1; x >= b - LOOKBACK; x--) {
      const s = await readState(x).catch(() => null);
      if (s) return { state: s, stale: true };
    }
    throw new Error("Staking data is not available right now.");
  });
}

export function latestPeopleStakes(bucket: number): Promise<number[] | null> {
  return readPeople(bucket).catch(() => null);
}

/** Oldest signature on a position account, for "days staked". Reads up to 3,000 signatures. */
export function positionAge(position: string): Promise<{ firstAt: number | null; complete: boolean }> {
  return unstable_cache(
    async () => {
      let before: string | undefined;
      let oldest: number | null = null;
      for (let page = 0; page < 3; page++) {
        const opts: Record<string, unknown> = { limit: 1000, commitment: "finalized" };
        if (before) opts.before = before;
        const sigs = await rpc<SigInfo[]>("getSignaturesForAddress", [position, opts]);
        if (!sigs.length) return { firstAt: oldest, complete: true };
        oldest = sigs.at(-1)?.blockTime ?? oldest;
        if (sigs.length < 1000) return { firstAt: oldest, complete: true };
        before = sigs.at(-1)!.signature;
      }
      return { firstAt: oldest, complete: false };
    },
    ["eco-age-v1", position],
    { revalidate: 12 * 3600 },
  )();
}
