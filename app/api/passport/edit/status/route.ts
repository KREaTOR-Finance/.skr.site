import { NextRequest } from "next/server";
import { bad, fail, isSignature, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { withConnection } from "@/app/lib/serverRpc";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const sig = req.nextUrl.searchParams.get("sig") ?? "";
  if (!isSignature(sig)) return bad("That isn't a transaction signature.");
  try {
    const status = await withConnection(async (c) => (await c.getSignatureStatuses([sig], { searchTransactionHistory: false })).value[0]);
    return json({
      confirmed: Boolean(status && !status.err && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized")),
      failed: Boolean(status?.err),
      status: status?.confirmationStatus ?? null,
    });
  } catch (e) {
    return fail(e);
  }
}
