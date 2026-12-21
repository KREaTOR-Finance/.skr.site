// Stamps: a first-class Passport feature, separate from Trophies. A stamp means "I was there".
// This file is the reviewed registry of event collections that give a stamp, plus the matching rules.
// Shared by the server (lookup) and the browser (types). No network access here.
//
// Round 1 sources:
//  - "verified": an event NFT from this reviewed list, read with Helius DAS. Earned only, never typed in.
//  - "community": a stamp from a meetup hosted on SKR.site ("by <name>.skr"), read from the Solana Attestation
//    Service (app/lib/meetups). Round 1 runs on devnet only, so these carry network: "devnet".
//
// Adding an event: only after review. The issuer must prove the collection is theirs (their official site
// or X account naming the collection or issuer address), and Helius must show the NFTs match that issuer.

export type StampSource = "verified" | "community";

/** One stamp on a Passport, as returned by /api/passport/stamps. */
export interface Stamp {
  /** Stable id, used for the device-only hidden list. */
  id: string;
  source: StampSource;
  /** Registry entry this stamp came from. */
  eventId: string;
  /** Short name on the stamp, two lines. */
  stamp: [string, string];
  /** Full event name. */
  title: string;
  year: number;
  /** One plain line about how it was earned. */
  detail: string;
  ink: string;
  /** The on-chain asset (verified NFT stamps) that proves it. */
  asset?: string;
  /** "View on Solscan" target. */
  solscan: string;
  /** Community stamps only: the host's .skr name. */
  host?: string;
  /** Community stamps only: registered but not checked in yet (an outlined "visa", no ink). */
  pending?: boolean;
  /** Community stamps only: the network the record lives on (Round 1: devnet test records). */
  network?: "devnet" | "mainnet";
  /** Community stamps only: the event page on skr.site (path form). */
  url?: string;
  /** Community stamps only: when the record was written (unix seconds). */
  at?: number;
}

export type VerifiedStatus = "verified" | "best-guess";

export interface NftStampRule {
  id: string;
  status: VerifiedStatus;
  title: string;
  year: number;
  stamp: [string, string];
  detail: string;
  ink: string;
  /** The update authority every genuine NFT of this event has (Helius DAS authorities[].address). */
  authority: string;
  name: string;
  symbol: string;
  description: string;
  compressed: boolean;
  attributes: Record<string, string>;
  jsonUriHost: string;
}

/**
 * Reviewed list. Only "verified" entries give a stamp.
 * Seeker Summer Badge (2026): checked 2026-12-15 with Helius DAS. All 2,982 badges under this authority share
 * the same name, symbol, description, attributes and metadata host, and Solana Mobile's blog (Jul 7, 2026)
 * describes Seeker Summer badges. It is an online event; Thomas decided online badges count.
 * Solana Hacker House LA (Feb 2022) is left out on purpose: it looks like a collab drop sold by purchase.
 */
export const STAMP_REGISTRY: NftStampRule[] = [
  {
    id: "seeker-summer-2026",
    status: "verified",
    title: "Seeker Summer 2026",
    year: 2026,
    stamp: ["Seeker", "Summer"],
    detail: "Earned by completing Seeker Summer quests.",
    ink: "#00c9a7",
    authority: "7AM9m8SPUvHgfnkpLUWbnvetdKVn6NyRgu86stYidQEX",
    name: "Seeker Summer Badge",
    symbol: "SKRBADGE",
    description: "Earned by completing the Seeker Summer Event quests on GameTerminal.",
    compressed: true,
    attributes: { Event: "Seeker Summer Event", Type: "Summer Badge" },
    jsonUriHost: "foodconnect.astrolab.live",
  },
];

/** The subset of a Helius DAS asset the matcher reads. */
export interface DasAssetLike {
  id: string;
  burnt?: boolean;
  interface?: string;
  compression?: { compressed?: boolean } | null;
  ownership?: { owner?: string } | null;
  authorities?: { address?: string }[] | null;
  content?: {
    json_uri?: string | null;
    metadata?: {
      name?: string | null;
      symbol?: string | null;
      description?: string | null;
      attributes?: { trait_type?: string; value?: unknown }[] | null;
    } | null;
  } | null;
}

function hostOf(uri: string | null | undefined): string {
  try {
    return uri ? new URL(uri).host.toLowerCase() : "";
  } catch {
    return "";
  }
}

/**
 * The registry entry an asset earns a stamp for, or null.
 * The name alone never counts: the update authority and every metadata field must match, the asset must be
 * owned by this wallet now, and it must not be burnt.
 */
export function matchStampRule(asset: DasAssetLike, owner: string, registry: NftStampRule[] = STAMP_REGISTRY): NftStampRule | null {
  if (!asset || asset.burnt) return null;
  if (!owner || asset.ownership?.owner !== owner) return null;
  const authorities = (asset.authorities ?? []).map((a) => a.address);
  const md = asset.content?.metadata ?? {};
  for (const rule of registry) {
    if (rule.status !== "verified") continue;
    if (!authorities.includes(rule.authority)) continue;
    if (md.name !== rule.name || md.symbol !== rule.symbol || md.description !== rule.description) continue;
    if (Boolean(asset.compression?.compressed) !== rule.compressed) continue;
    if (hostOf(asset.content?.json_uri) !== rule.jsonUriHost) continue;
    const attrs = md.attributes ?? [];
    const ok = Object.entries(rule.attributes).every(([k, v]) => attrs.some((a) => a.trait_type === k && a.value === v));
    if (!ok) continue;
    return rule;
  }
  return null;
}

export function stampFromRule(rule: NftStampRule, assetId: string): Stamp {
  return {
    id: `nft:${rule.id}:${assetId}`,
    source: "verified",
    eventId: rule.id,
    stamp: rule.stamp,
    title: rule.title,
    year: rule.year,
    detail: rule.detail,
    ink: rule.ink,
    asset: assetId,
    solscan: `https://solscan.io/token/${assetId}`,
  };
}

/** All verified stamps for a wallet from its DAS assets: one stamp per event, even if it holds several. */
export function stampsFromAssets(assets: DasAssetLike[], owner: string, registry: NftStampRule[] = STAMP_REGISTRY): Stamp[] {
  const byEvent = new Map<string, Stamp>();
  for (const asset of assets) {
    const rule = matchStampRule(asset, owner, registry);
    if (rule && !byEvent.has(rule.id)) byEvent.set(rule.id, stampFromRule(rule, asset.id));
  }
  return [...byEvent.values()];
}

/** Verified stamps first, then community meetup stamps ("by <name>.skr"): inked ones, then pending visas. */
export function mergeStampSources(verified: Stamp[], community: Stamp[] = []): Stamp[] {
  const inked = community.filter((s) => !s.pending).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const pending = community.filter((s) => s.pending).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return [...verified, ...inked, ...pending];
}
