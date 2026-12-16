// Tiny in-memory cache with a short TTL and in-flight de-duplication. It keeps repeat lookups for the
// same name, wallet or token check from hitting the RPC again while the data is still fresh.
// Failures are never cached. Free: no external service, lives in the server instance.
interface Entry<T> { expires: number; value: Promise<T> }

const store = new Map<string, Entry<unknown>>();
const MAX_ENTRIES = 2000;

export function ttlCached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > now) return hit.value;

  if (store.size >= MAX_ENTRIES) {
    for (const [k, v] of store) if (v.expires <= now) store.delete(k);
    if (store.size >= MAX_ENTRIES) store.clear();
  }
  const value = load();
  store.set(key, { expires: now + ttlMs, value });
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  return value;
}

/** Drops cached entries whose key starts with one of the prefixes (after a write we know changed them). */
export function forgetTtl(...prefixes: string[]) {
  for (const k of store.keys()) if (prefixes.some((p) => k.startsWith(p))) store.delete(k);
}

export function clearTtlCache() {
  store.clear();
}

export const TTL = {
  name: 30_000,
  profile: 30_000,
  sgt: 5 * 60_000,
  records: 30_000,
  vault: 60_000,
} as const;
