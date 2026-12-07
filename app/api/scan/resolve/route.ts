import { NextRequest } from "next/server";
import { resolveSkrDomain } from "@/app/lib/resolver";
import { bad, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

// Forward .skr lookup through Solana Mobile's official skr-domain package.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const name = (req.nextUrl.searchParams.get("name") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,63}(\.skr)?$/.test(name)) return bad("That isn't a .skr name.");
  const result = await resolveSkrDomain(name);
  if (result.status === "error") return json({ error: "We couldn't read this name right now. Please try again in a moment." }, { status: 502 });
  return json({ name: result.domain, owner: result.owner ?? null }, { cache: "public, s-maxage=30, stale-while-revalidate=60" });
}
