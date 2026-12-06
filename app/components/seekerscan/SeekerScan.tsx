"use client";

import { useEffect, useRef } from "react";
import "./seekerscan.css";
import "./extra.css";
import AppNav from "./AppNav";

// SeekerScan explorer + SKR metrics, mounted as a small vanilla module so it reuses the round-one
// parser and renderer exactly (seekerscan/src). Hash routes: #/w/<wallet>, #/tx/<sig>, #/skr/<name>, #/metrics.
export default function SeekerScan() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./ui.js").then((m) => {
      if (!dead && root.current) cleanup = m.mount(root.current);
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, []);
  return (
    <div className="ss" ref={root}>
      <div className="app">
        <AppNav active="scan" />
        <form className="search" id="ss-search" autoComplete="off">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="ss-q" type="search" inputMode="search" spellCheck={false} autoCapitalize="off" placeholder="Wallet, transaction or name.skr" aria-label="Search a wallet, transaction or .skr name" />
          <button type="submit" className="go" aria-label="Search">Go</button>
        </form>
        <main id="ss-main"><div className="state"><div className="spinner" />Loading…</div></main>
        <footer className="ss-foot">
          <span>SKR.site · read-only, never signs</span>
          <span><a href="/privacy">Privacy</a> · <a href="/support">Support</a> · <a href="/terms">Terms</a></span>
        </footer>
      </div>
    </div>
  );
}
