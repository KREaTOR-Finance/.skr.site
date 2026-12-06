import { NextRequest } from "next/server";
import { resolveSkr } from "@/seekerscan/src/names.js";
import { bad, fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const name = (req.nextUrl.searchParams.get("name") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,64}(\.skr)?$/.test(name)) return bad("That isn't a .skr name.");
  try {
    const owner = await resolveSkr(name);
    return json({ name: name.endsWith(".skr") ? name : `${name}.skr`, owner }, { cache: "public, s-maxage=300" });
  } catch (e) {
    return fail(e);
  }
}
