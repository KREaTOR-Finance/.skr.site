// Stamps and trophies are earned only, from on-chain facts SKR.site already reads for a Passport.
// Thomas approved these four starter rules (pt51u): Seeker Genesis Token holder, owns a .skr name,
// holds SKR, stakes SKR. Nothing is typed in, bought, self-reported or granted by hand.
// This module is the single source of truth for the web, /api/passport/view, and tests.
// The native app 2.0.1 applies the same rules to the same facts (components/passport3d/earned.ts).

export interface CardFacts {
  name: string;
  address: string;
  sgt: boolean;
  liquid: number;
  staked: number;
  yieldEarned: number;
  sol: string;
  picture?: string;
}

export type TrophyKind = "cup" | "swap" | "coin" | "gem";
export type EarnedId = "sgt" | "name" | "holder" | "staker";

export interface Earned {
  id: EarnedId;
  label: string;
  desc: string;
  kind: TrophyKind;
  stamp: [string, string];
  ink: string;
  rot: number;
}

/** Callers must pass sgt only when the official check returned "yes" — never for "unknown" or "no". */
export function earnedFor(d: CardFacts): Earned[] {
  const out: Earned[] = [];
  if (d.sgt) {
    out.push({
      id: "sgt",
      label: "Seeker Genesis Token",
      desc: "This wallet holds a Seeker Genesis Token, checked on Solana.",
      kind: "cup",
      stamp: ["Seeker", "Genesis"],
      ink: "#00c9a7",
      rot: -0.18,
    });
  }
  if (d.name) {
    out.push({
      id: "name",
      label: ".skr name",
      desc: `This wallet owns ${d.name} (AllDomains, on Solana).`,
      kind: "swap",
      stamp: [".SKR", "Name"],
      ink: "#9b7bff",
      rot: 0.12,
    });
  }
  if (d.liquid + d.staked > 0) {
    out.push({
      id: "holder",
      label: "SKR holder",
      desc: "This wallet holds SKR, in the wallet or staked.",
      kind: "coin",
      stamp: ["SKR", "Holder"],
      ink: "#ffb547",
      rot: -0.05,
    });
  }
  if (d.staked > 0) {
    out.push({
      id: "staker",
      label: "SKR staker",
      desc: "This wallet has SKR staked in the SKR staking program.",
      kind: "gem",
      stamp: ["SKR", "Staker"],
      ink: "#ff6b6b",
      rot: 0.2,
    });
  }
  return out;
}

/** Map a Passport view (resolved name + official profile) onto card facts and the earned list. */
export function earnedFromProfile(input: {
  name?: string | null;
  address?: string | null;
  sgt?: "yes" | "no" | "unknown" | boolean | null;
  liquid?: number | null;
  staked?: number | null;
  yieldEarned?: number | null;
  sol?: string | null;
  picture?: string | null;
}): { facts: CardFacts; earned: Earned[] } {
  const facts: CardFacts = {
    name: input.name || "",
    address: input.address || "",
    sgt: input.sgt === true || input.sgt === "yes",
    liquid: Number(input.liquid || 0),
    staked: Number(input.staked || 0),
    yieldEarned: Number(input.yieldEarned || 0),
    sol: input.sol || "—",
    picture: input.picture || undefined,
  };
  return { facts, earned: facts.name || facts.address ? earnedFor(facts) : [] };
}
