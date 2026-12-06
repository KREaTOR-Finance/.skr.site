import { NextRequest } from "next/server";
import { loadBurnMetrics } from "@/seekerscan/src/burnMetrics.js";
import { fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";
export const maxDuration = 60;

// SKR buy-and-burn totals. Burns happen once a day, so the CDN can serve one answer for 5 minutes.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  try {
    return json(await loadBurnMetrics(), { cache: "public, s-maxage=300, stale-while-revalidate=600" });
  } catch (e) {
    return fail(e);
  }
}
