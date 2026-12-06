import { NextRequest } from "next/server";
import { getTransaction } from "@/seekerscan/src/api.js";
import { bad, fail, isSignature, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const sig = req.nextUrl.searchParams.get("sig") ?? "";
  if (!isSignature(sig)) return bad("That isn't a transaction signature.");
  try {
    const tx = await getTransaction(sig);
    // A confirmed transaction never changes, so the CDN can keep it for a day.
    return json({ tx }, { cache: "public, s-maxage=86400" });
  } catch (e) {
    return fail(e);
  }
}
