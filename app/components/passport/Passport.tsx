"use client";

import { useEffect, useRef } from "react";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";

export default function Passport() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./passport.js").then((m) => {
      if (!dead && root.current) cleanup = m.mount(root.current);
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, []);
  return (
    <div className="ss pp" ref={root}>
      <div className="app">
        <AppNav active="passport" />
        <form className="search" id="pp-form" autoComplete="off">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input id="pp-q" type="search" spellCheck={false} autoCapitalize="off" placeholder="Your name.skr or wallet" aria-label="Your .skr name or wallet address" />
          <button type="submit" className="go">Show</button>
        </form>
        <main>
          <h1 className="pp-title display">Your Seeker Passport</h1>
          <p className="pp-lede">A card made only from what Solana says about a wallet: its .skr name, the Seeker check and its SKR. Drag it to spin, tap it to flip.</p>
          <div className="pp-stage" id="pp-stage" />
          <div className="pp-tools">
            <div className="pp-colors" id="pp-colors" role="group" aria-label="Card color" />
            <button type="button" className="chip" id="pp-flip">Flip card</button>
          </div>
          <p className="note" id="pp-status">Type a .skr name above to make a card. Nothing to connect, nothing to sign.</p>
        </main>
        <footer className="ss-foot">
          <span>SKR.site · read-only, never signs</span>
          <span><a href="/privacy">Privacy</a> · <a href="/support">Support</a> · <a href="/terms">Terms</a></span>
        </footer>
      </div>
    </div>
  );
}
