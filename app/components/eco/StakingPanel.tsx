"use client";

// Read-only "Staking" panel for the Passport and name.skr.site: stake, weight in the vault, rank,
// days staked and an unlock countdown. Data: /api/ecosystem/staker (SKR staking program accounts).
import { useEffect, useState } from "react";
import "./eco.css";
import { clock, countdown, skr, solscanAcct } from "./format";

interface Staker {
  found: boolean;
  message?: string;
  wallet?: string;
  name?: string | null;
  position?: string;
  staked?: number;
  unstaking?: number;
  unlockAt?: number | null;
  weightPercent?: number | null;
  treasury?: boolean;
  rank?: number | null;
  people?: number | null;
  firstAt?: number | null;
  ageComplete?: boolean | null;
  snapshotAt?: number | null;
}

function Acc({ v }: { v: "exact" | "estimated" | "unavailable" }) {
  return <span className={`acc acc-${v}`}>{v}</span>;
}

export default function StakingPanel({ wallet: fixed }: { wallet?: string }) {
  const [wallet, setWallet] = useState<string | null>(fixed ?? null);
  const [res, setRes] = useState<{ for: string; d: Staker | null; err: boolean } | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  // On /passport the card script announces each wallet it loads.
  useEffect(() => {
    if (fixed) return;
    const on = (e: Event) => setWallet((e as CustomEvent<{ address: string }>).detail.address);
    document.addEventListener("pp:wallet", on);
    return () => document.removeEventListener("pp:wallet", on);
  }, [fixed]);

  useEffect(() => {
    if (!wallet) return;
    let dead = false;
    fetch(`/api/ecosystem/staker?q=${encodeURIComponent(wallet)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => !dead && setRes({ for: wallet, d: j, err: false }))
      .catch(() => !dead && setRes({ for: wallet, d: null, err: true }));
    return () => {
      dead = true;
    };
  }, [wallet]);

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!wallet) return null;
  const mine = res && res.for === wallet ? res : null;
  const d = mine?.d ?? null;
  const err = !!mine?.err;
  const days = d?.firstAt ? Math.floor((now - d.firstAt) / 86_400) : null;
  return (
    <section className="panel stk" aria-labelledby="stk-h">
      <h2 id="stk-h">Staking</h2>
      {err ? (
        <p className="note">Staking numbers couldn&apos;t be read right now. Try again in a moment.</p>
      ) : !d ? (
        <div className="sk-wrap" role="status"><span className="sr">Loading</span><span className="sk sk-line w80" /><span className="sk sk-line w60" /></div>
      ) : !d.found ? (
        <p className="note">{d.message || "No stake found."}</p>
      ) : !d.staked && !d.unstaking ? (
        <p className="note">This wallet has no SKR staked right now. <Acc v="exact" /></p>
      ) : (
        <>
          <div className="stk-grid">
            <div><small>Staked, SKR</small><b>{skr(d.staked, (d.staked ?? 0) < 1000 ? 2 : 0)}</b><Acc v="exact" /></div>
            <div>
              <small>Weight in the vault</small>
              <b>{d.weightPercent == null ? "—" : d.weightPercent < 0.0001 ? "<0.0001%" : `${d.weightPercent.toFixed(4)}%`}</b>
              <Acc v={d.weightPercent == null ? "unavailable" : "exact"} />
            </div>
            <div>
              <small>Rank among people</small>
              <b>{d.treasury ? "Treasury-size" : d.rank ? `${skr(d.rank)} of ${skr(d.people)}` : "—"}</b>
              <Acc v={d.treasury || d.rank ? "exact" : "unavailable"} />
            </div>
            <div>
              <small>Days staked</small>
              <b>{days === null ? "—" : `${d.ageComplete ? "" : "at least "}${skr(days)}`}</b>
              <Acc v={days === null ? "unavailable" : d.ageComplete ? "exact" : "estimated"} />
            </div>
          </div>
          {d.unstaking ? (
            <p className="stk-exit">
              {skr(d.unstaking, 2)} SKR is leaving the vault: {d.unlockAt ? `${countdown(d.unlockAt, now)} (unlocks ${clock(d.unlockAt)})` : "unlock time unavailable"}. <Acc v="exact" />
            </p>
          ) : null}
          <details className="stk-src"><summary>Source</summary>
            Source: this wallet&apos;s stake account in the SKR staking program. Days staked count from the account&apos;s first transaction{d.ageComplete === false ? " (older history was too long to read in full)" : ""}. Rank leaves out wallets with {skr(50_000_000)}+ SKR staked (our leaderboard rule){d.snapshotAt ? ` and uses our snapshot from ${clock(d.snapshotAt)}` : ""}.{" "}
            {d.position && <a href={solscanAcct(d.position)} target="_blank" rel="noopener noreferrer">View on Solscan</a>}
          </details>
        </>
      )}
    </section>
  );
}
