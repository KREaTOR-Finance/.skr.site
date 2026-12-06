// One door to the network.
// - On the skr.site server (Next.js API routes, no window): the Helius key comes from the server-only
//   env var HELIUS_API_KEY and is swapped in here, right before the request leaves the server. It is
//   never sent to a browser or bundled into client code or the APK.
// - Node scripts and tests use the same server path (key from env, or the public RPC without one).
// - The old Android native bridge path is kept only for the standalone round-one build.

export const HELIUS_KEY_TOKEN = "__HELIUS_KEY__";
const pending = new Map();
let seq = 0;

function bridge() {
  return typeof window !== "undefined" ? window.SeekerNative : undefined;
}

if (typeof window !== "undefined") {
  window.__seekerResponse = (id, status, body) => {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    p.resolve({ status, body });
  };
}

export function hasNative() {
  return !!bridge();
}

function serverKey() {
  if (typeof window !== "undefined" || typeof process === "undefined") return "";
  const direct = (process.env.HELIUS_API_KEY || "").trim();
  if (direct) return direct;
  // Fallback: a Helius URL already configured in the server's RPC list (server-side read only).
  const lists = [process.env.SOLANA_RPC_URLS, process.env.NEXT_PUBLIC_SOLANA_RPC_URLS].filter(Boolean).join(",");
  const m = lists.match(/helius-rpc\.com\/?\?api-key=([A-Za-z0-9-]+)/);
  return m ? m[1] : "";
}

export function hasHeliusKey() {
  const b = bridge();
  if (b) return !!b.hasHeliusKey();
  return !!serverKey();
}

export function saveHeliusKey(key) {
  const b = bridge();
  if (!b) throw new Error("Saving a key only works inside the app.");
  return b.setHeliusKey(String(key || "").trim());
}

export function clearHeliusKey() {
  const b = bridge();
  if (b) b.clearHeliusKey();
}

export async function request(method, url, body) {
  const b = bridge();
  if (b) {
    const id = `r${++seq}`;
    const res = await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      b.request(id, method, url, body == null ? "" : typeof body === "string" ? body : JSON.stringify(body));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error("The network took too long to answer."));
        }
      }, 30000);
    });
    return res;
  }
  if (url.includes(HELIUS_KEY_TOKEN)) {
    const key = serverKey();
    if (!key) throw new Error("Helius is not configured on this server.");
    url = url.split(HELIUS_KEY_TOKEN).join(encodeURIComponent(key));
  }
  const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : {}, body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.text() };
}

export async function requestJson(method, url, body) {
  const { status, body: text } = await request(method, url, body);
  const isHelius = url.includes("helius-rpc.com");
  const denied = isHelius ? "Our data provider refused the request. Please try again in a minute." : `The Solana network refused the request (HTTP ${status}). Please try again in a minute.`;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(status === 401 || status === 403 ? denied : `Unexpected answer from the network (HTTP ${status}).`);
  }
  if (status === 401 || status === 403) throw new Error(denied);
  if (status === 429) { const e = new Error("Too many requests right now. Wait a few seconds and try again."); e.status = 429; throw e; }
  if (status >= 400) throw new Error(data?.error?.message || data?.error || `Network error (HTTP ${status}).`);
  return data;
}

// A fetch-compatible function for libraries (web3.js Connection) so they also go through the bridge.
export async function bridgedFetch(input, init = {}) {
  const url = typeof input === "string" ? input : input.url;
  const { status, body } = await request(init.method || "GET", url, init.body ?? null);
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}
