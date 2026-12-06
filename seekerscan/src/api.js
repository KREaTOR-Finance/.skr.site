// Data sources. Helius (with the user's free key) is the main path. Without a key the app still works
// read-only through the free public Solana RPC, converting raw transactions to the same shape.
import { requestJson, HELIUS_KEY_TOKEN, hasHeliusKey } from "./net.js";
import { rpcToEnhanced, mergeHelius } from "./rpcAdapter.js";
import { SKR_MINT } from "./tokens.js";

const HELIUS_API = "https://mainnet.helius-rpc.com";
const PUBLIC_RPC = "https://api.mainnet-beta.solana.com";

export function rpcUrl() {
  return hasHeliusKey() ? `${HELIUS_API}/?api-key=${HELIUS_KEY_TOKEN}` : PUBLIC_RPC;
}

export function sourceLabel() {
  return hasHeliusKey() ? "helius" : "public";
}

export async function rpc(method, params) {
  const res = await requestJson("POST", rpcUrl(), { jsonrpc: "2.0", id: 1, method, params });
  if (res.error) throw new Error(res.error.message || "RPC error");
  return res.result;
}

export async function getBalances(address) {
  const [lamports, skr] = await Promise.all([
    rpc("getBalance", [address, { commitment: "confirmed" }]).then((r) => r.value),
    rpc("getTokenAccountsByOwner", [address, { mint: SKR_MINT }, { encoding: "jsonParsed", commitment: "confirmed" }]).then((r) =>
      r.value.reduce((sum, a) => sum + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n),
    ),
  ]);
  return { lamports: BigInt(lamports), skrRaw: skr };
}

const RAW_OPTS = { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" };

// Helius found the transaction; fetch the raw on-chain version too so amounts, logs and signers are exact.
async function withRaw(h) {
  const raw = await rpc("getTransaction", [h.signature, RAW_OPTS]).catch(() => null);
  return raw ? mergeHelius(rpcToEnhanced(raw, h.signature), h) : h;
}

async function mapLimit(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

// Wallet history, newest first. Returns { txs, next } where next is a cursor for "load more".
export async function getWalletHistory(address, { before, limit = 20 } = {}) {
  if (hasHeliusKey()) {
    let url = `${HELIUS_API}/v0/addresses/${address}/transactions?api-key=${HELIUS_KEY_TOKEN}&limit=${limit}&token-accounts=balanceChanged`;
    if (before) url += `&before-signature=${before}`;
    const txs = await requestJson("GET", url);
    if (!Array.isArray(txs)) throw new Error(txs?.error || "Helius returned something unexpected.");
    const merged = await mapLimit(txs, 4, withRaw);
    return { txs: merged, next: txs.length === limit ? txs[txs.length - 1].signature : null, source: "helius" };
  }
  const sigs = await rpc("getSignaturesForAddress", [address, { limit: Math.min(limit, 12), before }]);
  const txs = [];
  for (const s of sigs) {
    const raw = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]).catch(() => null);
    if (raw) txs.push(rpcToEnhanced(raw, s.signature));
  }
  return { txs, next: sigs.length === Math.min(limit, 12) ? sigs[sigs.length - 1].signature : null, source: "public" };
}

export async function getTransaction(signature) {
  if (hasHeliusKey()) {
    const res = await requestJson("POST", `${HELIUS_API}/v0/transactions?api-key=${HELIUS_KEY_TOKEN}`, { transactions: [signature] });
    if (!Array.isArray(res) || !res[0]) throw new Error("Transaction not found.");
    return withRaw(res[0]);
  }
  const raw = await rpc("getTransaction", [signature, RAW_OPTS]);
  if (!raw) throw new Error("Transaction not found. It may be too new or too old for the public network.");
  return rpcToEnhanced(raw, signature);
}

// Optional: token symbols from on-chain metadata via Helius DAS (shown as Best guess, never as verified).
export async function getAssetSymbols(mints) {
  if (!hasHeliusKey() || !mints.length) return {};
  const res = await requestJson("POST", rpcUrl(), { jsonrpc: "2.0", id: 1, method: "getAssetBatch", params: { ids: mints.slice(0, 100) } });
  const out = {};
  for (const a of res.result || []) {
    const sym = a?.content?.metadata?.symbol || a?.token_info?.symbol;
    if (a?.id && sym) out[a.id] = { symbol: sym, decimals: a?.token_info?.decimals };
  }
  return out;
}
