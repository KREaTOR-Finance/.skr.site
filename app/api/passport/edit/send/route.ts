import { NextRequest } from "next/server";
import { bad, fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { EditError, GuardError, relaySignedEdit } from "@/app/lib/passportEdit/server";

export const dynamic = "force-dynamic";

// Only for wallets that sign but can't send. The transaction is already signed in the wallet;
// it is re-checked against the allowlist before it's relayed. No keys here.
export async function POST(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  let body: { name?: string; wallet?: string; transaction?: string };
  try {
    body = await req.json();
  } catch {
    return bad("Send JSON.");
  }
  try {
    const signature = await relaySignedEdit({ name: body.name ?? "", wallet: body.wallet ?? "", transaction: body.transaction ?? "" });
    return json({ signature });
  } catch (e) {
    if (e instanceof EditError) return json({ error: e.message }, { status: e.status });
    if (e instanceof GuardError) return json({ error: `Refused: ${e.message}` }, { status: 409 });
    return fail(e);
  }
}
