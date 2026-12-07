// Real Seeker Genesis Token check, using Solana Mobile's official package. Never inferred:
// "unknown" (lookup failed) shows no badge, same as "no".
import { address } from "@solana/kit";
import { hasSeekerGenesisToken } from "@solana-mobile/skr-genesis-token";
import { withKitRpc } from "./serverRpc";
import { TTL, ttlCached } from "./ttlCache";

export type SgtStatus = "yes" | "no" | "unknown";

export async function checkSgt(wallet: string): Promise<SgtStatus> {
  try {
    const has = await ttlCached(`sgt:${wallet}`, TTL.sgt, () =>
      withKitRpc((rpc) => hasSeekerGenesisToken(rpc, address(wallet))),
    );
    return has ? "yes" : "no";
  } catch {
    return "unknown";
  }
}
