import { NextRequest } from "next/server";
import { json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { meetupErrorStatus } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(e: unknown) {
  const { status, message } = meetupErrorStatus(e);
  return json({ error: message }, { status });
}
import { openDoor } from "@/app/lib/meetups/server";

// The host signs the fixed door message (no transaction, no fee) and gets the door key for their event.
export async function POST(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    return json(await openDoor({ wallet: String(body.wallet ?? ""), message: String(body.message ?? ""), signature: String(body.signature ?? "") }));
  } catch (e) {
    return failed(e);
  }
}
