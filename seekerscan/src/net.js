// One door to the network. In the Android app every request goes through the native bridge, which
// only talks to an allowlist of hosts and adds the Helius key itself, so the key never reaches the
// web layer. In a desktop browser (preview/dev) it falls back to fetch with public endpoints only.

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

export function hasHeliusKey() {
  const b = bridge();
  if (b) return !!b.hasHeliusKey();
  return false;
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
  if (url.includes(HELIUS_KEY_TOKEN)) throw new Error("Helius needs the app (no key in the browser preview).");
  const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : {}, body: body == null ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  return { status: r.status, body: await r.text() };
}

export async function requestJson(method, url, body) {
  const { status, body: text } = await request(method, url, body);
  const isHelius = url.includes("helius-rpc.com");
  const denied = isHelius ? "The Helius key was rejected. Check it in Settings." : `The public Solana network refused the request (HTTP ${status}). Try again later or add a Helius key.`;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(status === 401 || status === 403 ? denied : `Unexpected answer from the network (HTTP ${status}).`);
  }
  if (status === 401 || status === 403) throw new Error(denied);
  if (status === 429) throw new Error("Too many requests right now. Wait a few seconds and try again.");
  if (status >= 400) throw new Error(data?.error?.message || data?.error || `Network error (HTTP ${status}).`);
  return data;
}

// A fetch-compatible function for libraries (web3.js Connection) so they also go through the bridge.
export async function bridgedFetch(input, init = {}) {
  const url = typeof input === "string" ? input : input.url;
  const { status, body } = await request(init.method || "GET", url, init.body ?? null);
  return new Response(body, { status, headers: { "content-type": "application/json" } });
}
