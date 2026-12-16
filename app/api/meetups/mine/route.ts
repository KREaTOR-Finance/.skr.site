import { NextRequest } from "next/server";
import { json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { meetupErrorStatus } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(e: unknown) {
  const { status, message } = meetupErrorStatus(e);
  return json({ error: message }, { status });
}
import { hostLabelFor, myMeetups, setup } from "@/app/lib/meetups/server";
import { isAddress } from "@/app/lib/scanServer";

// Read-only: the events a wallet hosts and the ones it registered for, plus the .skr name it can host as.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const wallet = req.nextUrl.searchParams.get("wallet") || "";
  try {
    setup();
    if (!isAddress(wallet)) return json({ error: "That isn't a wallet address." }, { status: 400 });
    const [mine, label] = await Promise.all([myMeetups(wallet), hostLabelFor(wallet)]);
    return json({ ...mine, hostAs: label });
  } catch (e) {
    return failed(e);
  }
}
