import { NextRequest } from "next/server";
import { json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { meetupErrorStatus } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(e: unknown) {
  const { status, message } = meetupErrorStatus(e);
  return json({ error: message }, { status });
}
import { prepareCheckin, prepareEvent, prepareRegister } from "@/app/lib/meetups/server";

// Builds an unsigned meetup transaction, checks it against the meetup guard, dry-runs it on devnet,
// and adds only SKR.site's issuer approval. Your wallet signs and pays the record's rent.
export async function POST(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? "");
    const label = String(body.label ?? "").toLowerCase();
    const slug = String(body.slug ?? "").toLowerCase();
    const wallet = String(body.wallet ?? "");
    if (kind === "event") return json(await prepareEvent({ label, wallet, draft: body.draft as never }));
    if (kind === "registration") return json(await prepareRegister({ label, slug, wallet }));
    if (kind === "checkin") return json(await prepareCheckin({ label, slug, wallet, code: String(body.code ?? "") }));
    return json({ error: "Unknown request." }, { status: 400 });
  } catch (e) {
    return failed(e);
  }
}
