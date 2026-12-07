// Pure decoders for SKR staking and dApp Store Guardian data. No network here, so it is unit-tested with fixtures.
// StakeConfig and UserStake field offsets follow the staking program's on-chain Anchor IDL
// (https://docs.solanamobile.com/solana-mobile-stack/skr). The 48-hour withdrawal cooldown is
// published in those same docs and is also read from StakeConfig.cooldown_seconds on chain.
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import {
  EVENT_IX_TAG,
  FLOW_MIN_SKR,
  GUARDIAN_APP_DISCRIMINATOR,
  GUARDIAN_APP_NAME_OFFSET,
  GUARDIAN_IX,
  GUARDIANS_PROGRAM,
  SHARE_SCALE,
  STAKING_EVENTS,
  STAKING_PROGRAM,
  TOKEN_DECIMALS,
  TREASURY_MIN_SKR,
} from "./constants";

const TOKEN_SCALE = 10n ** BigInt(TOKEN_DECIMALS);
const key = (b: Buffer | Uint8Array) => new PublicKey(b).toBase58();

export function readU128LE(b: Buffer, o: number): bigint {
  return b.readBigUInt64LE(o) + (b.readBigUInt64LE(o + 8) << 64n);
}

/** Raw token units (6 decimals) to SKR, without losing precision on large totals. */
export function toSkr(raw: bigint): number {
  return Number(raw / TOKEN_SCALE) + Number(raw % TOKEN_SCALE) / Number(TOKEN_SCALE);
}

export const sharesToRaw = (shares: bigint, price: bigint) => (shares * price) / SHARE_SCALE;

export interface StakeConfig {
  minimumStakeRaw: bigint;
  cooldownSeconds: number;
  totalSharesRaw: bigint;
  sharePriceRaw: bigint;
}

/** StakeConfig account. Offsets match the on-chain IDL: min_stake_amount @ 105, cooldown_seconds @ 113, total_shares @ 121, share_price @ 137. */
export function decodeStakeConfig(data: Buffer): StakeConfig {
  if (data.length < 153) throw new Error("Invalid StakeConfig account data");
  return {
    minimumStakeRaw: data.readBigUInt64LE(105),
    cooldownSeconds: Number(data.readBigUInt64LE(113)),
    totalSharesRaw: readU128LE(data, 121),
    sharePriceRaw: readU128LE(data, 137),
  };
}

export interface Position {
  key: string;
  wallet: string;
  pool: string;
  sharesRaw: bigint;
  pendingRaw: bigint;
  unstakeTs: number;
}

/** A UserStake account read with dataSlice {offset: 41, length: 128}, starting at the `user` field in the on-chain IDL. */
export function parseUserStakeSlice(pubkey: string, base64: string): Position | null {
  try {
    const d = Buffer.from(base64, "base64");
    if (d.length < 128) return null;
    return {
      key: pubkey,
      wallet: key(d.subarray(0, 32)),
      pool: key(d.subarray(32, 64)),
      sharesRaw: readU128LE(d, 64),
      pendingRaw: d.readBigUInt64LE(112),
      unstakeTs: Number(d.readBigInt64LE(120)),
    };
  } catch {
    return null;
  }
}

export interface ExitRow {
  position: string;
  wallet: string;
  amount: number;
  startedAt: number;
  unlockAt: number;
}

export interface Staker {
  wallet: string;
  stake: number;
  position: string;
}

export interface VaultSummary {
  at: number;
  totalStaked: number;
  vaultBalance: number;
  supply: number | null;
  sharePrice: number;
  cooldownSeconds: number;
  pending: number;
  cooling: number;
  withdrawable: number;
  horizon: { ready: number; next6h: number; next12h: number; next24h: number; next48h: number };
  exits24h: { count: number; amount: number };
  positions: number;
  stakers: number;
  people: number;
  pools: number;
  treasury: { count: number; amount: number; minSkr: number };
  leaderboard: Staker[];
  /** Every person's stake, largest first (SKR, rounded down), for rank lookups. */
  peopleStakes: number[];
  queue: ExitRow[];
  exits: ExitRow[];
}

/** Totals, the 48-hour exit queue and the people's leaderboard from one full UserStake scan. */
export function summarizeVault(input: {
  config: StakeConfig;
  positions: Position[];
  vaultRaw: bigint;
  supplyRaw: bigint | null;
  now: number;
  leaderboardSize?: number;
}): VaultSummary {
  const { config, positions, vaultRaw, supplyRaw, now } = input;
  const price = config.sharePriceRaw;
  const cooldown = config.cooldownSeconds;
  let pendingRaw = 0n;
  let readyRaw = 0n;
  const horizon = { ready: 0n, next6h: 0n, next12h: 0n, next24h: 0n, next48h: 0n };
  const exits24h = { count: 0, raw: 0n };
  const exits: ExitRow[] = [];
  const queue: ExitRow[] = [];
  const byWallet = new Map<string, { raw: bigint; position: string; biggest: bigint }>();
  const pools = new Set<string>();

  for (const p of positions) {
    if (p.sharesRaw > 0n) {
      pools.add(p.pool);
      const raw = sharesToRaw(p.sharesRaw, price);
      const cur = byWallet.get(p.wallet);
      if (!cur) byWallet.set(p.wallet, { raw, position: p.key, biggest: raw });
      else {
        cur.raw += raw;
        if (raw > cur.biggest) {
          cur.biggest = raw;
          cur.position = p.key;
        }
      }
    }
    if (p.pendingRaw > 0n) {
      pendingRaw += p.pendingRaw;
      const unlockAt = p.unstakeTs + cooldown;
      const left = unlockAt - now;
      if (left <= 0) {
        horizon.ready += p.pendingRaw;
        readyRaw += p.pendingRaw;
      } else if (left <= 6 * 3600) horizon.next6h += p.pendingRaw;
      else if (left <= 12 * 3600) horizon.next12h += p.pendingRaw;
      else if (left <= 24 * 3600) horizon.next24h += p.pendingRaw;
      else horizon.next48h += p.pendingRaw;
      const row = { position: p.key, wallet: p.wallet, amount: toSkr(p.pendingRaw), startedAt: p.unstakeTs, unlockAt };
      if (left > 0) queue.push(row);
      if (now - p.unstakeTs <= 86_400) {
        exits24h.count += 1;
        exits24h.raw += p.pendingRaw;
      }
      if (now - p.unstakeTs <= 2 * 86_400 && row.amount >= FLOW_MIN_SKR) exits.push(row);
    }
  }

  const all = [...byWallet.entries()].map(([wallet, v]) => ({ wallet, raw: v.raw, position: v.position }));
  all.sort((a, b) => (a.raw === b.raw ? 0 : a.raw > b.raw ? -1 : 1));
  const treasuryMinRaw = BigInt(TREASURY_MIN_SKR) * TOKEN_SCALE;
  const treasury = all.filter((s) => s.raw >= treasuryMinRaw);
  const people = all.filter((s) => s.raw < treasuryMinRaw);
  const size = input.leaderboardSize ?? 100;

  queue.sort((a, b) => b.amount - a.amount);
  exits.sort((a, b) => b.startedAt - a.startedAt);
  return {
    at: now,
    totalStaked: toSkr(sharesToRaw(config.totalSharesRaw, price)),
    vaultBalance: toSkr(vaultRaw),
    supply: supplyRaw === null ? null : toSkr(supplyRaw),
    sharePrice: Number(price) / Number(SHARE_SCALE),
    cooldownSeconds: cooldown,
    pending: toSkr(pendingRaw),
    cooling: toSkr(pendingRaw - readyRaw),
    withdrawable: toSkr(readyRaw),
    horizon: {
      ready: toSkr(horizon.ready),
      next6h: toSkr(horizon.next6h),
      next12h: toSkr(horizon.next12h),
      next24h: toSkr(horizon.next24h),
      next48h: toSkr(horizon.next48h),
    },
    exits24h: { count: exits24h.count, amount: toSkr(exits24h.raw) },
    positions: positions.length,
    stakers: all.length,
    people: people.length,
    pools: pools.size,
    treasury: { count: treasury.length, amount: toSkr(treasury.reduce((s, t) => s + t.raw, 0n)), minSkr: TREASURY_MIN_SKR },
    leaderboard: people.slice(0, size).map((s) => ({ wallet: s.wallet, stake: toSkr(s.raw), position: s.position })),
    peopleStakes: people.map((s) => Math.floor(toSkr(s.raw))),
    queue: queue.slice(0, 12),
    exits: exits.slice(0, 60),
  };
}

/** 1-based place among people (treasury-size wallets set aside), from a descending stake list. */
export function rankOf(peopleStakes: number[], stake: number): number | null {
  if (!(stake > 0)) return null;
  const s = Math.floor(stake);
  let lo = 0;
  let hi = peopleStakes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (peopleStakes[mid] > s) lo = mid + 1;
    else hi = mid;
  }
  return lo + 1;
}

// ---- transactions -------------------------------------------------------------------------------

interface RpcTx {
  slot?: number;
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    innerInstructions?: { index: number; instructions: { programIdIndex: number; accounts: number[]; data: string }[] }[];
    loadedAddresses?: { writable?: string[]; readonly?: string[] };
    logMessages?: string[];
  } | null;
  transaction?: {
    signatures?: string[];
    message?: {
      accountKeys?: (string | { pubkey: string })[];
      header?: { numRequiredSignatures: number };
      instructions?: { programIdIndex: number; accounts: number[]; data: string }[];
    };
  };
}

function txKeys(tx: RpcTx): string[] {
  const msg = (tx.transaction?.message?.accountKeys || []).map((k) => (typeof k === "string" ? k : k.pubkey));
  const loaded = tx.meta?.loadedAddresses || {};
  return [...msg, ...(loaded.writable || []), ...(loaded.readonly || [])];
}

function allInstructions(tx: RpcTx) {
  const top = tx.transaction?.message?.instructions || [];
  const inner = (tx.meta?.innerInstructions || []).flatMap((g) => g.instructions);
  return [...top, ...inner];
}

export type FlowKind = "stake" | "unstake" | "withdraw" | "cancel";

export interface FlowEvent {
  sig: string;
  at: number;
  kind: FlowKind;
  wallet: string;
  position: string;
  amount: number;
  exact: boolean;
}

/** Exact stake / unstake / withdraw / cancel amounts from the staking program's own events (event CPI). */
export function decodeStakingEvents(tx: RpcTx): FlowEvent[] {
  if (!tx || tx.meta?.err) return [];
  const sig = tx.transaction?.signatures?.[0];
  if (!sig) return [];
  const keys = txKeys(tx);
  const out: FlowEvent[] = [];
  for (const ix of allInstructions(tx)) {
    if (keys[ix.programIdIndex] !== STAKING_PROGRAM) continue;
    let d: Buffer;
    try {
      d = Buffer.from(bs58.decode(ix.data));
    } catch {
      continue;
    }
    if (d.length < 16 || d.subarray(0, 8).toString("hex") !== EVENT_IX_TAG) continue;
    const kind = STAKING_EVENTS[d.subarray(8, 16).toString("hex")];
    if (!kind) continue;
    const e = d.subarray(16);
    try {
      const position = key(e.subarray(0, 32));
      if (kind === "withdraw") {
        out.push({ sig, at: tx.blockTime ?? 0, kind, position, wallet: key(e.subarray(64, 96)), amount: toSkr(e.readBigUInt64LE(96)), exact: true });
        continue;
      }
      const wallet = key(e.subarray(96, 128));
      let raw: bigint;
      if (kind === "stake") raw = e.readBigUInt64LE(160);
      else raw = sharesToRaw(readU128LE(e, 160), readU128LE(e, 176));
      out.push({ sig, at: tx.blockTime ?? 0, kind, position, wallet, amount: toSkr(raw), exact: true });
    } catch {
      // A short or unexpected event: skip it rather than guess.
    }
  }
  return out;
}

export interface GuardianEvent {
  kind: "vote" | "propose";
  sig: string;
  at: number;
  app: string;
  versionCode: number;
  release: string;
  guardian?: string;
  approve?: boolean;
}

/** dApp Store Guardian votes and release requests. Vote data: [8] approve (1) / reject (0), [9..13] version
 *  code (u32), [13..45] release hash. Propose data: [8..12] version code, [12..44] release hash. */
export function decodeGuardianTx(tx: RpcTx): GuardianEvent[] {
  if (!tx || tx.meta?.err) return [];
  const sig = tx.transaction?.signatures?.[0];
  if (!sig) return [];
  const keys = txKeys(tx);
  const signers = new Set(keys.slice(0, tx.transaction?.message?.header?.numRequiredSignatures ?? 0));
  const out: GuardianEvent[] = [];
  for (const ix of allInstructions(tx)) {
    if (keys[ix.programIdIndex] !== GUARDIANS_PROGRAM) continue;
    let d: Buffer;
    try {
      d = Buffer.from(bs58.decode(ix.data));
    } catch {
      continue;
    }
    const disc = d.subarray(0, 8).toString("hex");
    const accts = ix.accounts.map((i) => keys[i]);
    if (disc === GUARDIAN_IX.vote && d.length >= 45) {
      const guardian = accts.find((a) => signers.has(a));
      if (!guardian || d[8] > 1) continue;
      out.push({ kind: "vote", sig, at: tx.blockTime ?? 0, guardian, approve: d[8] === 1, versionCode: d.readUInt32LE(9), release: d.subarray(13, 45).toString("hex"), app: accts[2] });
    } else if (disc === GUARDIAN_IX.propose && d.length >= 44) {
      out.push({ kind: "propose", sig, at: tx.blockTime ?? 0, versionCode: d.readUInt32LE(8), release: d.subarray(12, 44).toString("hex"), app: accts[2] });
    }
  }
  return out;
}

/** The name a publisher registered for its app, read from the Guardians app account. */
export function guardianAppName(data: Buffer): string | null {
  if (data.length < GUARDIAN_APP_NAME_OFFSET + 4 || data.subarray(0, 8).toString("hex") !== GUARDIAN_APP_DISCRIMINATOR) return null;
  const len = data.readUInt32LE(GUARDIAN_APP_NAME_OFFSET);
  if (len < 1 || len > 64 || GUARDIAN_APP_NAME_OFFSET + 4 + len > data.length) return null;
  const name = data.subarray(GUARDIAN_APP_NAME_OFFSET + 4, GUARDIAN_APP_NAME_OFFSET + 4 + len).toString("utf8").trim();
  return name && !/[\u0000-\u001f]/.test(name) ? name : null;
}

// ---- snapshot diffs (Flow between two scans) ----------------------------------------------------

/** Compact state per position: [shares in whole units (shares / 1e6), pending SKR (raw), unstake timestamp]. */
export type CompactPositions = Record<string, [number, string, number]>;

export function compactPositions(positions: Position[], price: bigint): CompactPositions {
  const out: CompactPositions = {};
  const min = BigInt(FLOW_MIN_SKR) * TOKEN_SCALE;
  for (const p of positions) {
    if (sharesToRaw(p.sharesRaw, price) < min && p.pendingRaw === 0n) continue;
    out[p.key.slice(0, 12)] = [Number(p.sharesRaw / TOKEN_SCALE), p.pendingRaw.toString(), p.unstakeTs];
  }
  return out;
}

export interface DiffMove {
  kind: FlowKind;
  position: string;
  wallet: string;
  amount: number;
  exact: boolean;
}

/** What changed between two scans, for moves of FLOW_MIN_SKR or more. Unstake and withdraw amounts are exact
 *  (the program stores the pending amount); stake amounts are estimated from the share change at today's price. */
export function diffPositions(prev: CompactPositions, positions: Position[], price: bigint): DiffMove[] {
  const out: DiffMove[] = [];
  const priceNum = Number(price) / Number(SHARE_SCALE);
  for (const p of positions) {
    const before = prev[p.key.slice(0, 12)];
    const shares = Number(p.sharesRaw / TOKEN_SCALE);
    const pending = p.pendingRaw;
    if (!before) {
      const value = shares * priceNum;
      if (value >= FLOW_MIN_SKR) out.push({ kind: "stake", position: p.key, wallet: p.wallet, amount: value, exact: false });
      continue;
    }
    const [s0, p0s, ts0] = before;
    const p0 = BigInt(p0s);
    if (pending > p0 && p.unstakeTs !== ts0) {
      const amt = toSkr(pending - p0);
      if (amt >= FLOW_MIN_SKR) out.push({ kind: "unstake", position: p.key, wallet: p.wallet, amount: amt, exact: true });
    } else if (pending === 0n && p0 > 0n) {
      const restored = (shares - s0) * priceNum;
      const amt = toSkr(p0);
      const cancelled = restored > 0 && Math.abs(restored - amt) <= Math.max(1, amt * 0.02);
      if (amt >= FLOW_MIN_SKR) out.push({ kind: cancelled ? "cancel" : "withdraw", position: p.key, wallet: p.wallet, amount: amt, exact: true });
      if (cancelled) continue;
    }
    const added = (shares - s0) * priceNum;
    if (added >= FLOW_MIN_SKR && !(pending === 0n && p0 > 0n && Math.abs(added - toSkr(p0)) <= Math.max(1, toSkr(p0) * 0.02))) {
      out.push({ kind: "stake", position: p.key, wallet: p.wallet, amount: added, exact: false });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}
