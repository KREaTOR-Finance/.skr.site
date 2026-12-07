"use client";

import { useEffect, useRef } from "react";
import "./seekerscan.css";
import "./extra.css";
import AppNav from "./AppNav";
import Foot from "./Foot";
import EcoLive from "../eco/EcoLive";
import "../eco/eco.css";

const DOCS = "https://docs.solanamobile.com/solana-mobile-stack/skr";
const PORTAL = "https://stake.solanamobile.com/";
const SKR_PAGE = "https://solanamobile.com/skr";
const WALLET_HELP = "https://wallet-help.solanamobile.com/en/articles/17560815-skr-staking-on-seed-vault-wallet";

// Seeker Ecosystem: Staked, Activity, Leaderboard and Guardian Votes (live, read from Solana on our server),
// then buy and burn and short explainers that repeat what Solana Mobile publishes, with links.
export default function Ecosystem() {
  const root = useRef<HTMLDivElement>(null);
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
          <h1 className="display eco-title">Seeker Ecosystem</h1>
          <p className="eco-intro">SKR is the token of the Solana Mobile ecosystem. Watch how much is staked, recent activity, the leaderboard and Guardian votes on dApp Store releases, all read live from Solana.</p>

          <EcoLive />

          <section className="panel" aria-labelledby="eco-metrics">
            <h2 id="eco-metrics">Buy and burn</h2>
            <div id="ss-main" aria-live="polite">
              <div className="sk-wrap" role="status"><span className="sr">Loading</span><span className="sk sk-big" /><span className="sk sk-line w80" /><span className="sk sk-line w60" /></div>
            </div>
          </section>

          <section className="panel" aria-labelledby="eco-staking">
            <h2 id="eco-staking">How staking works</h2>
            <p>SKR holders can stake their tokens. When you stake, your SKR is delegated to a Guardian.</p>
            <ul>
              <li>Only unlocked SKR can be staked.</li>
              <li>Staking epochs are 2 days. Unstaking is immediate and stops rewards right away.</li>
              <li>After you unstake there is a 48-hour wait before you can withdraw.</li>
              <li>Inflation starts at 10% and decays 25% per year until it reaches a 2% terminal rate.</li>
            </ul>
            <p className="note">Source: Solana Mobile docs and staking portal. SKR.site cannot stake for you.</p>
            <div className="eco-links">
              <a href={DOCS} target="_blank" rel="noopener noreferrer">SKR docs</a>
              <a href={PORTAL} target="_blank" rel="noopener noreferrer">Staking portal</a>
              <a href={WALLET_HELP} target="_blank" rel="noopener noreferrer">Seed Vault Wallet guide</a>
            </div>
          </section>

          <section className="panel" aria-labelledby="eco-guardians">
            <h2 id="eco-guardians">How Guardians work</h2>
            <p>Guardians are operators who verify Seeker devices and review dApp Store submissions. Each one votes onchain, and a majority decides.</p>
            <p>Guardians post a 250,000 SKR bond to take part, and they are rewarded in SKR. Stakers delegate to them.</p>
            <p className="note">Source: <a className="inline" href="https://solanamobile.com/skr" target="_blank" rel="noopener noreferrer">solanamobile.com/skr</a>. Live votes are in Guardian Votes above.</p>
            <div className="eco-links">
              <a href={SKR_PAGE} target="_blank" rel="noopener noreferrer">How Guardians work</a>
              <a href="https://solscan.io/account/DPJ58trLsF9yPrBa2pk6UaRkvqW8hWUYjawe788WBuqr" target="_blank" rel="noopener noreferrer">Solana Mobile Guardian Pool on Solscan</a>
            </div>
          </section>
        </main>
        <Foot />
      </div>
    </div>
  );
}
