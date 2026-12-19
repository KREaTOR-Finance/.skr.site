"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import StampsSection from "./StampsSection";

// Home: the Passport is the core ID, so the 3D card and a name lookup lead. SeekerScan and the SKR buy & burn count are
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
      window.location.replace("/burn");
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
            <p className="ph-line">Your on-chain ID, read from Solana.</p>
            <p className="pp-testing">Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</p>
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
          <StampsSection />
          <nav className="ph-entries" aria-label="More from SKR.site">
            <Link className="ph-tile" href="/scan">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
              <b>SeekerScan</b>
              <span>Any wallet or tx, in plain words</span>
            </Link>
            <Link className="ph-tile" href="/burn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.4.9 2.2 1.7 2.7C10.5 8.7 10.8 5.8 12 3z" /></svg>
              <b>SKR buy &amp; burn</b>
              <span>Daily burns, counted on-chain</span>
            </Link>
          </nav>
        </main>
        <Foot />
      </div>
    </div>
  );
}
