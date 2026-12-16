// Server-only (imported only by API routes): reads a wallet's NFTs with Helius DAS (getAssetsByOwner) and returns its verified event stamps.
// The Helius key stays in server env vars and is never returned to the browser or logged.
import { heliusUrl } from "./serverRpc";
import { ttlCached } from "./ttlCache";
import { communityStamps } from "./meetups/server";
import { mergeStampSources, stampsFromAssets, type DasAssetLike, type Stamp } from "./stampRegistry";

const STAMPS_TTL_MS = 5 * 60_000;
const PAGE_LIMIT = 1000;
const MAX_PAGES = 5;

async function dasAssetsByOwner(owner: string): Promise<DasAssetLike[]> {
  const url = heliusUrl();
  if (!url) throw new Error("Stamp lookup unavailable");
  const all: DasAssetLike[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "stamps",
        method: "getAssetsByOwner",
        params: { ownerAddress: owner, page, limit: PAGE_LIMIT, options: { showUnverifiedCollections: true } },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`Stamp lookup failed (${res.status})`);
    const body = (await res.json()) as { result?: { items?: DasAssetLike[] }; error?: { message?: string } };
    if (body.error || !body.result) throw new Error("Stamp lookup failed");
    const items = body.result.items ?? [];
    all.push(...items);
    if (items.length < PAGE_LIMIT) break;
  }
  return all;
}

/** Verified event stamps for a wallet, cached for a few minutes per wallet. */
export async function loadEventStamps(owner: string): Promise<Stamp[]> {
  const verified = await ttlCached(`stamps:${owner}`, STAMPS_TTL_MS, async () => stampsFromAssets(await dasAssetsByOwner(owner), owner));
  // Community meetup stamps ("by <name>.skr") from SAS, with a short cache so a fresh check-in shows within seconds.
  // Only when meetups are switched on (Round 1: devnet previews). A failure never hides verified stamps.
  const community = await communityStamps(owner).catch(() => [] as Stamp[]);
  return mergeStampSources(verified, community);
}
