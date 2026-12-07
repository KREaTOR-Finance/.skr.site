import { NextRequest } from "next/server";
import { bad, fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { EditError, GuardError, preparePassportEdit } from "@/app/lib/passportEdit/server";

export const dynamic = "force-dynamic";

// Builds and dry-runs an unsigned Passport record update. Never signs, never sends.
export async function POST(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  let body: { name?: string; wallet?: string; changes?: { record: string; value: string }[] };
  try {
    body = await req.json();
  } catch {
    return bad("Send JSON.");
  }
  try {
    const result = await preparePassportEdit({ name: body.name ?? "", wallet: body.wallet ?? "", changes: body.changes ?? [] });
    return json(result);
  } catch (e) {
    if (e instanceof EditError) return json({ error: e.message }, { status: e.status });
    if (e instanceof GuardError) return json({ error: `Refused: ${e.message}` }, { status: 409 });
    return fail(e);
  }
}
