"use client";

import { useEffect, useRef, useState } from "react";
import "./seekerscan.css";
import "./extra.css";
import AppNav from "./AppNav";
import Foot from "./Foot";
import EcoLive, { TABS, type TabId } from "../eco/EcoLive";
import "../eco/eco.css";

const DOCS = "https://docs.solanamobile.com/solana-mobile-stack/skr";
const PORTAL = "https://stake.solanamobile.com/";
const SKR_PAGE = "https://solanamobile.com/skr";
const WALLET_HELP = "https://wallet-help.solanamobile.com/en/articles/17560815-skr-staking-on-seed-vault-wallet";

// Live SKR metrics: one section at a time (Staked, Activity, Leaderboard, Guardians, Burn), all read from Solana
// on our server. The "how it works" explainers sit in one collapsed Learn more, with links to Solana Mobile.
export default function Ecosystem() {
  const root = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TabId>("staked");
  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace(/^#eco-/, "");
      const t = TABS.find((x) => x.id === h);
      if (t) setTab(t.id);
    };
    const id = window.setTimeout(fromHash, 0);
    window.addEventListener("hashchange", fromHash);
    return () => { window.clearTimeout(id); window.removeEventListener("hashchange", fromHash); };
  }, []);
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./ui.js").then((m) => {
      if (!dead && root.current) cleanup = m.mountMetrics(root.current);
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, []);
  return (
    <div className="ss" ref={root}>
      <div className="app">
        <AppNav active="ecosystem" />
        <main className="eco">
          <h1 className="display eco-title">SKR metrics</h1>
          <nav className="eco-jump" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.id} href={`#eco-${t.id}`} aria-current={tab === t.id ? "page" : undefined} className={tab === t.id ? "on" : undefined} onClick={(e) => { e.preventDefault(); setTab(t.id); history.replaceState(null, "", `#eco-${t.id}`); }}>{t.label}</a>
            ))}
          </nav>

          <EcoLive tab={tab} />

          <section className="panel" aria-labelledby="eco-metrics" hidden={tab !== "burn"}>
            <h2 id="eco-metrics" className="sr">Buy and burn</h2>
            <div id="ss-main" aria-live="polite">
              <div className="sk-wrap" role="status"><span className="sr">Loading</span><span className="sk sk-big" /><span className="sk sk-line w80" /><span className="sk sk-line w60" /></div>
            </div>
          </section>

          <details className="panel eco-learn">
            <summary>Learn more</summary>
            <h2>Staking</h2>
            <ul>
              <li>Only unlocked SKR can be staked, and it is delegated to a Guardian.</li>
              <li>Epochs are 2 days. Unstaking stops rewards right away; withdrawing takes 48 hours.</li>
              <li>Inflation starts at 10% and decays 25% a year to a 2% floor.</li>
            </ul>
            <h2>Guardians</h2>
            <p>Guardians verify Seeker devices and review dApp Store submissions. They post a 250,000 SKR bond, are paid in SKR, and a majority vote decides.</p>
            <p className="note">Source: Solana Mobile docs. SKR.site can&apos;t stake for you.</p>
            <div className="eco-links">
              <a href={DOCS} target="_blank" rel="noopener noreferrer">SKR docs</a>
              <a href={PORTAL} target="_blank" rel="noopener noreferrer">Staking portal</a>
              <a href={WALLET_HELP} target="_blank" rel="noopener noreferrer">Seed Vault guide</a>
              <a href={SKR_PAGE} target="_blank" rel="noopener noreferrer">Guardians</a>
              <a href="https://solscan.io/account/DPJ58trLsF9yPrBa2pk6UaRkvqW8hWUYjawe788WBuqr" target="_blank" rel="noopener noreferrer">Guardian Pool on Solscan</a>
            </div>
          </details>
        </main>
        <Foot />
      </div>
    </div>
  );
}
