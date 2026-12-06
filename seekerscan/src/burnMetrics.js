// Live SKR buy-and-burn numbers. History is bundled in the app (counted from chain, see
// scripts/collect-burns.js); anything newer is read live through the app's network layer
// (Helius if a key is saved, public RPC otherwise).
import { rpc } from "./api.js";
import { SKR_MINT } from "./tokens.js";
import { BURN_WALLET, BURN_MEMO, BURN_SNAPSHOT, combineBurns, officialBurnRaw, percentOfInitial } from "./burn.js";

const MAX_TX_FETCHES = 40;

async function findNewBurns(snap) {
  const newest = snap.burns[snap.burns.length - 1];
  const sigs = await rpc("getSignaturesForAddress", [BURN_WALLET, { until: newest?.sig, limit: 100, commitment: "finalized" }]);
  const ok = sigs.filter((s) => !s.err);
  // Burns carry the memo, so look at those first; the rest are checked too (in case the memo ever changes) up to a cap.
  const ordered = [...ok.filter((s) => (s.memo || "").includes(BURN_MEMO)), ...ok.filter((s) => !(s.memo || "").includes(BURN_MEMO))];
  const out = [];
  let partial = ordered.length > MAX_TX_FETCHES;
  for (const s of ordered.slice(0, MAX_TX_FETCHES)) {
    const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "finalized" }]).catch(() => null);
    if (!tx) { partial = true; continue; }
    const raw = officialBurnRaw(tx.transaction.message.instructions);
    if (raw !== null) out.push({ sig: s.signature, time: s.blockTime ?? tx.blockTime, raw: raw.toString() });
  }
  return { burns: out, partial };
}

export async function loadBurnMetrics() {
  const snap = BURN_SNAPSHOT;
  let live = [];
  let liveError = null;
  let partial = false;
  let supplyRaw = null;
  try {
    const r = await findNewBurns(snap);
    live = r.burns;
    partial = r.partial;
  } catch (e) {
    liveError = e.message || String(e);
  }
  try {
    supplyRaw = BigInt((await rpc("getTokenSupply", [SKR_MINT, { commitment: "finalized" }])).value.amount);
  } catch {
    /* supply is optional */
  }
  const c = combineBurns(snap, live);
  const usdc = BigInt(snap.buys.usdcRawTotal);
  return {
    total: c.total,
    percent: percentOfInitial(c.total),
    count: c.all.length,
    recent: c.all.slice(0, 10),
    last: c.all[0],
    first: c.all[c.all.length - 1],
    liveCount: c.liveCount,
    liveError,
    partial,
    supplyRaw,
    fetchedAt: Math.floor(Date.now() / 1000),
    snapshotAsOf: snap.asOf,
    spent: { usdcRaw: usdc, buys: snap.buys.count, funder: snap.buys.vaults[0], asOf: snap.asOf },
  };
}
