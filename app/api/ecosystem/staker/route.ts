import { NextRequest } from "next/server";
import { bad, fail, isAddress, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { latestPeopleStakes, latestState, positionAge } from "@/app/lib/eco/snapshot";
import { rankOf } from "@/app/lib/eco/decode";
import { TREASURY_MIN_SKR } from "@/app/lib/eco/constants";
import { loadSkrProfile, userStakePosition } from "@/app/lib/skrProfile";
import { resolveSkrDomain, reverseResolveWallet } from "@/app/lib/resolver";

export const runtime = "nodejs";
export const maxDuration = 60;

// One staker's place: stake, weight in the vault, rank among people, days staked and unlock time. Read-only.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q || q.length > 80) return bad("Enter a .skr name or a wallet address.");
  try {
    let wallet = q;
    let name: string | null = null;
    if (!isAddress(q)) {
      const r = await resolveSkrDomain(q.toLowerCase().endsWith(".skr") ? q : `${q}.skr`);
      if (r.status === "invalid") return bad("That isn't a valid .skr name or wallet.");
      if (!r.owner) return json({ found: false, query: q, message: r.status === "error" ? "Lookup is busy. Try again in a moment." : "That .skr isn't claimed yet." });
      wallet = r.owner;
      name = r.domain;
    }
    const position = userStakePosition(wallet);
    const [profile, latest] = await Promise.all([loadSkrProfile(wallet), latestState().catch(() => null)]);
    if (!name) name = (await reverseResolveWallet(wallet).catch(() => null))?.domain ?? null;
    const total = latest?.state.vault.totalStaked ?? null;
    const treasury = profile.staked >= TREASURY_MIN_SKR;
    const people = latest ? await latestPeopleStakes(latest.state.bucket) : null;
    const hasStake = profile.staked > 0 || profile.unstaking > 0;
    const age = hasStake ? await positionAge(position).catch(() => null) : null;
    return json(
      {
        found: true,
        wallet,
        name,
        position,
        staked: profile.staked,
        unstaking: profile.unstaking,
        unlockAt: profile.cooldownEndsAt,
        weightPercent: total && profile.staked > 0 ? (profile.staked / total) * 100 : null,
        treasury,
        rank: !treasury && people ? rankOf(people, profile.staked) : null,
        people: latest?.state.vault.people ?? null,
        firstAt: age?.firstAt ?? null,
        ageComplete: age?.complete ?? null,
        snapshotAt: latest?.state.at ?? null,
      },
      { cache: "public, s-maxage=30, stale-while-revalidate=60" },
    );
  } catch (e) {
    return fail(e);
  }
}
