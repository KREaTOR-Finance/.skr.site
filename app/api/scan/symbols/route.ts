import { NextRequest } from "next/server";
import { getAssetSymbols } from "@/seekerscan/src/api.js";
import { fail, isAddress, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

// Token symbols from on-chain metadata (shown as Best guess, never as verified).
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const mints = [...new Set((req.nextUrl.searchParams.get("mints") ?? "").split(",").map((s) => s.trim()).filter(isAddress))].slice(0, 50);
  if (!mints.length) return json({ symbols: {} });
  try {
    return json({ symbols: await getAssetSymbols(mints) }, { cache: "public, s-maxage=86400" });
  } catch (e) {
    return fail(e);
  }
}
