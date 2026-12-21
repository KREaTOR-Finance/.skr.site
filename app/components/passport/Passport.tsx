"use client";

import { useEffect, useRef } from "react";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import PassportTutorial from "./PassportTutorial";
import EditPassport from "./EditPassport";
import StampsSection from "./StampsSection";
import StakingPanel from "../eco/StakingPanel";
import { TestingNote } from "../meetups/parts";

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
          <TestingNote />
          <div className="pp-heading">
            <h1 className="pp-title display">Your Seeker Passport</h1>
            <PassportTutorial />
          </div>
          <p className="pp-lede">A card made only from what Solana says about a wallet: its .skr name, the Seeker check and its SKR. Drag it to spin, tap it to flip. Stamps and trophies are earned only, from on-chain facts.</p>
          <div className="pp-stage" id="pp-stage" />
          <div className="pp-tools">
            <div className="pp-color-wrap">
              <div className="pp-colors" id="pp-colors" role="group" aria-label="Card color preview" />
              <p className="pp-color-label">Preview only, not saved</p>
            </div>
            <div className="pp-tool-btns">
              <button type="button" className="chip" id="pp-stamps" hidden>Stamps</button>
              <button type="button" className="chip" id="pp-flip">Flip card</button>
            </div>
          </div>
          <div className="pp-trophies" id="pp-trophies" hidden>
            <p className="pp-trophies-label">Trophies · earned only</p>
            <div className="pp-shelf" id="pp-shelf" />
            <div className="pp-trophy-chips" id="pp-trophy-chips" role="group" aria-label="Earned trophies" />
            <p className="note" id="pp-trophy-desc" />
          </div>
          <StampsSection />
          <p className="note" id="pp-gl-tip" hidden>This device isn&apos;t showing the 3D card, so you&apos;re seeing a flat version. Flip the card to see the back. You can still read every fact.</p>
          <p className="note" id="pp-status">Type a .skr name above to make a card. Browsing is read-only: nothing to connect, nothing to sign.</p>
          <div id="pp-pic-tip" />
          <StakingPanel />
          <EditPassport />
        </main>
        <Foot />
      </div>
    </div>
  );
}
