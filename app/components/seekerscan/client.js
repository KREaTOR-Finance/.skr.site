// Browser side of SeekerScan on skr.site. Every chain read goes to skr.site's own API routes, which call
// Helius on the server. No key, RPC URL or secret ever reaches the browser or the Android app.
const revive = (_k, v) => (v && typeof v === "object" && typeof v.$big === "string" && Object.keys(v).length === 1 ? BigInt(v.$big) : v);

async function api(path) {
  let res;
  try {
    res = await fetch(path, { headers: { accept: "application/json" } });
  } catch {
    throw new Error("Couldn't reach skr.site. Check your connection and try again.");
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text, revive);
  } catch {
    throw new Error(`Unexpected answer from skr.site (HTTP ${res.status}).`);
  }
  if (res.status === 429) throw new Error(data?.error || "Too many requests right now. Wait a few seconds and try again.");
  if (!res.ok) throw new Error(data?.error || `Something went wrong (HTTP ${res.status}).`);
  return data;
}

const q = encodeURIComponent;
export const getWallet = (address, before) => api(`/api/scan/wallet?address=${q(address)}${before ? `&before=${q(before)}` : ""}`);
export const getTransaction = (sig) => api(`/api/scan/tx?sig=${q(sig)}`).then((d) => d.tx);
export const resolveSkr = (name) => api(`/api/scan/resolve?name=${q(name)}`).then((d) => d.owner);
export const getAssetSymbols = (mints) => (mints.length ? api(`/api/scan/symbols?mints=${q(mints.join(","))}`).then((d) => d.symbols || {}) : Promise.resolve({}));
export const loadBurnMetrics = () => api("/api/metrics/burn");

const reverseCache = new Map();
export async function reverseSkr(address) {
  if (!reverseCache.has(address)) {
    reverseCache.set(address, api(`/api/scan/names?addresses=${q(address)}`).then((d) => d.names?.[address] || null).catch(() => null));
  }
  return reverseCache.get(address);
}
