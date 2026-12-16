import { NextRequest } from "next/server";
import { json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { meetupErrorStatus } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failed(e: unknown) {
  const { status, message } = meetupErrorStatus(e);
  return json({ error: message }, { status });
}
import { relay } from "@/app/lib/meetups/server";

// Re-checks a wallet-signed meetup transaction (guard + both signatures) and sends it to devnet.
export async function POST(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    return json(await relay({ kind: String(body.kind ?? "") as never, wallet: String(body.wallet ?? ""), transaction: String(body.transaction ?? "") }));
  } catch (e) {
    return failed(e);
  }
}
