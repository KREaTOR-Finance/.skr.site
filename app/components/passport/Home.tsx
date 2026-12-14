"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";

// Home: the Passport is the core ID, so the 3D card and a name lookup lead. SeekerScan and SKR metrics are
// compact entry points below. Old SeekerScan links (skr.site/#/tx/..., #/w/..., #/skr/...) still work:
// they are forwarded to /scan with the same hash.
const SAMPLE = "moneysauce.skr";
const SCAN_HASH = /^#\/(w|tx|skr|about|settings)(\/|$)/;

export default function Home() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = window.location.hash;
    if (SCAN_HASH.test(h)) {
      window.location.replace("/scan" + h);
      return;
    }
    if (h === "#/metrics") {
      window.location.replace("/ecosystem");
      return;
    }
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./passport.js").then((m) => {
      if (!dead && root.current) cleanup = m.mount(root.current, { home: true, sample: SAMPLE });
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, []);
  return (
    <div className="ss pp ph" ref={root}>
      <div className="app">
        <AppNav active="passport" />
        <main>
          <section className="ph-hero">
            <h1 className="ph-title display">Your Seeker Passport</h1>
            <p className="ph-line">Your on-chain ID. Earned, not bought.</p>
            <form className="search ph-search" id="pp-form" autoComplete="off">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input id="pp-q" type="search" spellCheck={false} autoCapitalize="off" placeholder="Find a Passport: name.skr" aria-label="Find a Passport by .skr name or wallet" />
              <button type="submit" className="go">Find</button>
            </form>
            <div className="pp-stage" id="pp-stage" />
            <div id="pp-colors" hidden />
            <div className="ph-actions">
              <a className="btn" href="/passport">Your Passport</a>
              <button type="button" className="chip" id="pp-stamps" hidden>Stamps</button>
              <button type="button" className="chip" id="pp-flip">Flip</button>
            </div>
            <p className="note" id="pp-gl-tip" hidden>No 3D on this device, so this is a flat card. Flip to see the back.</p>
            <p className="note ph-status" id="pp-status" role="status" aria-live="polite">Reading Solana…</p>
          </section>
          <nav className="ph-entries" aria-label="More from SKR.site">
            <Link className="ph-tile" href="/scan">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
              <b>SeekerScan</b>
              <span>Any wallet or tx, in plain words</span>
            </Link>
            <Link className="ph-tile" href="/ecosystem">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" /></svg>
              <b>SKR metrics</b>
              <span>Live staking and burns</span>
            </Link>
          </nav>
        </main>
        <Foot />
      </div>
    </div>
  );
}
