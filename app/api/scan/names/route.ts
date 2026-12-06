import { NextRequest } from "next/server";
import { reverseSkr } from "@/seekerscan/src/names.js";
import { fail, isAddress, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

// Reverse .skr lookups for up to 6 addresses at once (AllDomains).
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const list = [...new Set((req.nextUrl.searchParams.get("addresses") ?? "").split(",").map((s) => s.trim()).filter(isAddress))].slice(0, 6);
  try {
    const names: Record<string, string | null> = {};
    await Promise.all(list.map(async (a) => (names[a] = await reverseSkr(a))));
    return json({ names }, { cache: "public, s-maxage=3600" });
  } catch (e) {
    return fail(e);
  }
}
