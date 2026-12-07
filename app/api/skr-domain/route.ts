import { NextRequest } from "next/server";
import { resolveSkrDomain } from "@/app/lib/resolver";
import { bad, fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const name = (req.nextUrl.searchParams.get("name") ?? "").trim();
  if (!name) return bad("name required");
  try {
    const result = await resolveSkrDomain(name);
    return json(result, { cache: "public, s-maxage=30, stale-while-revalidate=60" });
  } catch (e) {
    return fail(e);
  }
}
