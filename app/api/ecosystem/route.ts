import { NextRequest } from "next/server";
import { fail, json, rateLimited, tooMany } from "@/app/lib/scanServer";
import { latestState } from "@/app/lib/eco/snapshot";
import { flowView, guardianView } from "@/app/lib/eco/view";
import { BLOG_GUARDIANS, DOCS_SKR, GUARDIANS_CONFIG, GUARDIANS_PROGRAM, STAKE_CONFIG, STAKE_VAULT, STAKING_PROGRAM, TREASURY_MIN_SKR } from "@/app/lib/eco/constants";

export const runtime = "nodejs";
export const maxDuration = 60;

// Staked, Activity, Leaderboard and Guardian Votes from the latest 15-minute snapshot. Read-only.
export async function GET(req: NextRequest) {
  if (rateLimited(req)) return tooMany();
  try {
    const { state, stale } = await latestState();
    const now = Math.floor(Date.now() / 1000);
    const name = (w: string) => state.names[w]?.n ?? null;
    const v = state.vault;
    return json(
      {
        at: state.at,
        stale,
        sources: { stakingProgram: STAKING_PROGRAM, stakeConfig: STAKE_CONFIG, stakeVault: STAKE_VAULT, guardiansProgram: GUARDIANS_PROGRAM, guardiansConfig: GUARDIANS_CONFIG, docs: DOCS_SKR, guardiansPost: BLOG_GUARDIANS },
        vault: {
          totalStaked: v.totalStaked,
          vaultBalance: v.vaultBalance,
          supply: v.supply,
          sharePrice: v.sharePrice,
          cooldownSeconds: v.cooldownSeconds,
          pending: v.pending,
          cooling: v.cooling,
          withdrawable: v.withdrawable,
          horizon: v.horizon,
          exits24h: v.exits24h,
          positions: v.positions,
          stakers: v.stakers,
          pools: v.pools,
          queue: v.queue.map((q) => ({ ...q, name: name(q.wallet), sig: state.exitReceipts[`${q.position}:${q.startedAt}`] ?? null })),
        },
        flow: flowView(state, now),
        top: {
          people: v.people,
          treasury: { ...v.treasury, minSkr: TREASURY_MIN_SKR },
          rows: v.leaderboard.map((r, i) => ({ rank: i + 1, ...r, name: name(r.wallet) })),
        },
        guardians: guardianView(state.guardian, now),
      },
      { cache: "public, s-maxage=60, stale-while-revalidate=300" },
    );
  } catch (e) {
    return fail(e);
  }
}
