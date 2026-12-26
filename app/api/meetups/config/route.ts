import { json } from "@/app/lib/scanServer";
import { publicConfig } from "@/app/lib/meetups/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public: whether meetups are on, which network, and the public addresses the guards check against.
export async function GET() {
  return json(publicConfig(), { cache: "public, s-maxage=60" });
}
