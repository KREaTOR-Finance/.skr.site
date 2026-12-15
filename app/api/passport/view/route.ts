import { NextRequest } from "next/server";
import { resolveSkrDomain } from "@/app/lib/resolver";
import { loadSkrProfile } from "@/app/lib/skrProfile";
import { readRecords } from "@/app/lib/passportEdit/server";
import { EDITABLE_RECORDS, socialLinks, type EditableRecord } from "@/app/lib/passportEdit/records";
import { withConnection } from "@/app/lib/serverRpc";
import { bad, fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { getBalances } from "@/seekerscan/src/api.js";
import { earnedFromProfile } from "@/app/lib/passportEarned";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// One read-only JSON view of a Passport (used by the native app): owner, picture, records, balances, earned.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const name = (req.nextUrl.searchParams.get("name") ?? "").trim();
  if (!name) return bad("name required");
  try {
    const result = await resolveSkrDomain(name);
    if (!result.owner) return json({ ...result, records: {}, links: [], earned: [] }, { cache: "public, s-maxage=15" });
    const [records, profile, lamports] = await Promise.all([
      withConnection((c) => readRecords(c, result.label)).catch(() => ({})),
      loadSkrProfile(result.owner).catch(() => null),
      getBalances(result.owner).then((b) => Number(b.lamports)).catch(() => null),
    ]);
    const values: Partial<Record<EditableRecord, string>> = {};
    for (const r of EDITABLE_RECORDS) {
      const v = (records as Partial<Record<EditableRecord, { value?: string }>>)[r]?.value;
      if (v) values[r] = v;
    }
    const { earned } = earnedFromProfile({
      name: result.domain,
      address: result.owner,
      sgt: profile?.sgt,
      liquid: profile?.liquid,
      staked: profile?.staked,
      yieldEarned: profile?.yieldEarned,
      picture: result.picture,
    });
    return json(
      { ...result, records: values, links: socialLinks(values), profile, lamports, earned },
      { cache: "public, s-maxage=15, stale-while-revalidate=30" },
    );
  } catch (e) {
    return fail(e);
  }
}
