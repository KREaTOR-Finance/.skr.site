import { hasHeliusKey } from "@/seekerscan/src/net.js";
import { json } from "@/app/lib/scanServer";

export const runtime = "nodejs";

// Says which data source the server is using. Never returns the key itself.
export async function GET() {
  return json({ ok: true, source: hasHeliusKey() ? "helius" : "public" });
}
