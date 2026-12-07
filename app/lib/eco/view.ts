// Shapes a snapshot into what the Ecosystem page shows. Pure, so it is unit-tested.
import { FLOW_MIN_SKR, GUARDIAN_KEYS, type GuardianConfidence, type GuardianSource } from "./constants";
import type { FlowKind, GuardianEvent } from "./decode";
import type { EcoState, FlowRow } from "./snapshot";

export interface FlowItem {
  kind: FlowKind;
  wallet: string;
  name: string | null;
  amount: number;
  /** exact = read from the transaction or the account; estimated = from a change in shares between two scans. */
  accuracy: "exact" | "estimated";
  at: number;
  sig: string | null;
  position: string;
  unlockAt?: number;
}

const nameOf = (s: EcoState, w: string) => s.names[w]?.n ?? null;

export function flowView(s: EcoState, now: number) {
  const items: FlowItem[] = s.flow
    .filter((r: FlowRow) => r.amount >= FLOW_MIN_SKR)
    .map((r) => ({ kind: r.kind, wallet: r.wallet, name: nameOf(s, r.wallet), amount: r.amount, accuracy: r.exact ? "exact" : "estimated", at: r.at, sig: r.sig || null, position: r.position }));
  // Exits still cooling are read straight from their accounts, so they are complete for the last 48 hours.
  for (const e of s.vault.exits) {
    const dup = items.some((i) => i.kind === "unstake" && i.position === e.position && Math.abs(i.at - e.startedAt) < 180);
    if (dup) continue;
    items.push({ kind: "unstake", wallet: e.wallet, name: nameOf(s, e.wallet), amount: e.amount, accuracy: "exact", at: e.startedAt, sig: s.exitReceipts[`${e.position}:${e.startedAt}`] ?? null, position: e.position, unlockAt: e.unlockAt });
  }
  items.sort((a, b) => b.at - a.at);
  const dayAgo = now - 86_400;
  const today = items.filter((i) => i.at >= dayAgo);
  const biggest = today.reduce<FlowItem | null>((m, i) => (!m || i.amount > m.amount ? i : m), null);
  const since = Math.max(s.flowSince, dayAgo);
  const sum = (k: FlowKind) => today.filter((i) => i.kind === k && i.at >= since).reduce((t, i) => t + i.amount, 0);
  return {
    items: items.slice(0, 120),
    biggest,
    minSkr: FLOW_MIN_SKR,
    /** Stakes and withdrawals are only seen since this time (our first snapshot in the last day). */
    since,
    trend: {
      staked: sum("stake"),
      withdrawn: sum("withdraw"),
      exitsStarted: s.vault.exits24h.amount,
      exitsCount: s.vault.exits24h.count,
    },
  };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}

export interface ReleaseView {
  release: string;
  app: string;
  name: string | null;
  versionCode: number;
  requestedAt: number | null;
  requestSig: string | null;
  lastAt: number;
  votes: { guardian: string; who: string; confidence: GuardianConfidence; approve: boolean; at: number; seconds: number | null; sig: string }[];
  approvals: number;
  rejections: number;
}

export function guardianView(g: EcoState["guardian"], now: number) {
  const dayAgo = now - 86_400;
  const byRelease = new Map<string, { propose?: GuardianEvent; votes: GuardianEvent[] }>();
  for (const e of g.events) {
    const r = byRelease.get(e.release) || { votes: [] };
    if (e.kind === "propose") r.propose = r.propose && r.propose.at < e.at ? r.propose : e;
    else r.votes.push(e);
    byRelease.set(e.release, r);
  }
  const releases: ReleaseView[] = [];
  for (const [release, r] of byRelease) {
    const first = r.propose ?? r.votes[0];
    if (!first) continue;
    const lastAt = Math.max(r.propose?.at ?? 0, ...r.votes.map((v) => v.at));
    if (lastAt < dayAgo) continue;
    const votes = r.votes
      .map((v) => {
        const id = GUARDIAN_KEYS[v.guardian!];
        return {
        guardian: v.guardian!,
        who: id?.name ?? `${v.guardian!.slice(0, 4)}…${v.guardian!.slice(-4)}`,
        confidence: (id?.confidence ?? "unknown") as GuardianConfidence,
        approve: !!v.approve,
        at: v.at,
        seconds: r.propose ? Math.max(0, v.at - r.propose.at) : null,
        sig: v.sig,
        };
      })
      .sort((a, b) => a.at - b.at);
    releases.push({
      release,
      app: first.app,
      name: g.apps[first.app] ?? null,
      versionCode: first.versionCode,
      requestedAt: r.propose?.at ?? null,
      requestSig: r.propose?.sig ?? null,
      lastAt,
      votes,
      approvals: votes.filter((v) => v.approve).length,
      rejections: votes.filter((v) => !v.approve).length,
    });
  }
  releases.sort((a, b) => b.lastAt - a.lastAt);

  const votes24 = g.events.filter((e) => e.kind === "vote" && e.at >= dayAgo);
  const keys = [...new Set([...Object.keys(GUARDIAN_KEYS), ...votes24.map((v) => v.guardian!)])];
  const guardians = keys.map((k) => {
    const mine = votes24.filter((v) => v.guardian === k);
    const secs = releases.flatMap((r) => r.votes.filter((v) => v.guardian === k && v.seconds !== null).map((v) => v.seconds!));
    const id = GUARDIAN_KEYS[k];
    return {
      key: k,
      name: id?.name ?? null,
      confidence: (id?.confidence ?? "unknown") as GuardianConfidence,
      how: id?.how ?? "This voting key is not in a source we can name yet.",
      sources: (id?.sources ?? []) as GuardianSource[],
      votes24h: mine.length,
      approvals24h: mine.filter((v) => v.approve).length,
      rejections24h: mine.filter((v) => !v.approve).length,
      medianSeconds24h: median(secs),
      lastVoteAt: g.events.find((e) => e.kind === "vote" && e.guardian === k)?.at ?? null,
    };
  });
  return {
    releases: releases.slice(0, 30),
    guardians,
    since: g.since,
    today: { votes: votes24.length, releases: releases.length, apps: new Set(releases.map((r) => r.app)).size },
  };
}
