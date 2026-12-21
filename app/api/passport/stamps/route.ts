import { NextRequest } from "next/server";
import { bad, fail, isAddress, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { isSolanaPubkey, normalizeSkrDomain, resolveSkrDomain, reverseResolveWallet } from "@/app/lib/resolver";
import { loadEventStamps } from "@/app/lib/eventStampsServer";
import { meetupsCluster } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Read-only: the event stamps on a Passport, for a .skr name or a wallet address.
// ?wallet=<address> or ?name=<name.skr> (or ?q= either).
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const p = req.nextUrl.searchParams;
  const q = (p.get("wallet") || p.get("name") || p.get("q") || "").trim();
  if (!q) return bad("wallet or name required");

  let owner: string | null = null;
  let name: string | null = null;
  try {
    if (isSolanaPubkey(q) && isAddress(q)) {
      owner = q;
      const rev = await reverseResolveWallet(q).catch(() => null);
      name = rev?.domain ?? null;
    } else if (normalizeSkrDomain(q)) {
      const resolved = await resolveSkrDomain(q);
      if (resolved.status === "error") return fail(new Error("unavailable"));
      name = resolved.domain;
      owner = resolved.owner ?? null;
      if (!owner) return json({ name, owner: null, stamps: [] }, { cache: "public, s-maxage=60" });
    } else {
      return bad("That isn't a valid .skr name or wallet address.");
    }
    const stamps = await loadEventStamps(owner);
    // With meetups on, a fresh check-in should show at once, so skip the CDN cache.
    return json({ name, owner, stamps }, { cache: meetupsCluster() ? "no-store" : "public, s-maxage=60, stale-while-revalidate=300" });
  } catch (e) {
    return fail(e);
  }
}
