// Plain JSON-RPC over our server endpoints (Helius first). The key stays in server env vars; errors are
// reduced to the method name and status so nothing secret can leak into logs or responses.
import { rpcEndpoints } from "../serverRpc";

const TIMEOUT_MS = 25_000;

async function post(url: string, method: string, params: unknown[]) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw Object.assign(new Error(`${method} failed (HTTP ${res.status})`), { status: res.status });
  const body = (await res.json()) as { result?: unknown; error?: { code?: number } };
  if (body.error) throw new Error(`${method} failed (RPC ${body.error.code ?? "error"})`);
  return body.result;
}

/** Tries Helius, then any other configured endpoint, then the public RPC. Heavy scans can opt out of the
 *  public fallback, which rejects them anyway. */
export async function rpc<T>(method: string, params: unknown[], opts: { publicFallback?: boolean } = {}): Promise<T> {
  let urls = rpcEndpoints();
  if (opts.publicFallback === false) {
    const filtered = urls.filter((u) => !u.includes("api.mainnet-beta.solana.com"));
    if (filtered.length) urls = filtered;
  }
  let last: unknown;
  for (const url of urls) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return (await post(url, method, params)) as T;
      } catch (e) {
        last = e;
        const status = (e as { status?: number }).status;
        if (status === 429) await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        else break;
      }
    }
  }
  throw last ?? new Error(`${method} failed`);
}

/** Runs tasks with a small concurrency limit (Helius free tier allows about 10 requests a second). */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export interface SigInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}

export const getTx = <T>(sig: string) =>
  rpc<T | null>("getTransaction", [sig, { encoding: "json", commitment: "finalized", maxSupportedTransactionVersion: 1 }]);
