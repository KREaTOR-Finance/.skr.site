import { NextRequest } from "next/server";
import { reverseResolveWallet } from "@/app/lib/resolver";
import { isAddress, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

// Primary .skr name for up to 6 addresses at once, through the official skr-domain package.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const list = [...new Set((req.nextUrl.searchParams.get("addresses") ?? "").split(",").map((s) => s.trim()).filter(isAddress))].slice(0, 6);
  const names: Record<string, string | null> = {};
  await Promise.all(list.map(async (a) => {
    const r = await reverseResolveWallet(a);
    names[a] = r.status === "found" ? r.domain ?? null : null;
  }));
  return json({ names }, { cache: "public, s-maxage=300, stale-while-revalidate=600" });
}
