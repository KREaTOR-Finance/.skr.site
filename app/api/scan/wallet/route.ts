import { NextRequest } from "next/server";
import { getBalances, getWalletHistory } from "@/seekerscan/src/api.js";
import { bad, fail, isAddress, isSignature, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const address = req.nextUrl.searchParams.get("address") ?? "";
  const before = req.nextUrl.searchParams.get("before") ?? undefined;
  if (!isAddress(address)) return bad("That isn't a wallet address.");
  if (before && !isSignature(before)) return bad("Bad page cursor.");
  try {
    const [history, balances] = await Promise.all([
      getWalletHistory(address, before ? { before, limit: 20 } as { limit: number } : {}),
      before ? Promise.resolve(null) : getBalances(address),
    ]);
    return json({ history, balances }, { cache: before ? "public, s-maxage=300" : "public, s-maxage=15, stale-while-revalidate=30" });
  } catch (e) {
    return fail(e);
  }
}
