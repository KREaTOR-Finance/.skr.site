import { NextRequest } from "next/server";
import { json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { meetupErrorStatus } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(e: unknown) {
  const { status, message } = meetupErrorStatus(e);
  return json({ error: message }, { status });
}
import { eventDetails, setup } from "@/app/lib/meetups/server";

// Read-only: one event, its counts, the host's record and (with ?wallet=) the viewer's own status.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const p = req.nextUrl.searchParams;
  const label = (p.get("label") || "").toLowerCase();
  const slug = (p.get("slug") || "").toLowerCase();
  const wallet = p.get("wallet") || undefined;
  try {
    setup();
    if (!/^[a-z0-9-]{1,63}$/.test(label) || !/^[a-z0-9-]{3,40}$/.test(slug)) return json({ error: "That isn't an event link." }, { status: 400 });
    const d = await eventDetails(label, slug, wallet);
    if (!d) return json({ error: "That event wasn't found." }, { status: 404 });
    return json(d);
  } catch (e) {
    return failed(e);
  }
}
