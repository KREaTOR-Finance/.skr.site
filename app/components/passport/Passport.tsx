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
          <input id="pp-q" type="search" spellCheck={false} autoCapitalize="off" placeholder="Find a Passport: name.skr" aria-label="Find a Passport by .skr name or wallet" />
          <button type="submit" className="go">Find</button>
        </form>
        <main>
          <div className="pp-heading">
            <h1 className="pp-title display">Your Passport</h1>
            <PassportTutorial />
          </div>
          <p className="pp-lede">Drag to spin. Tap to flip.</p>
          <p className="pp-testing">Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</p>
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
          <StampsSection />
          <div className="pp-trophies" id="pp-trophies" hidden>
            <p className="pp-trophies-label">Trophies · earned only</p>
            <div className="pp-shelf" id="pp-shelf" />
            <div className="pp-trophy-chips" id="pp-trophy-chips" role="group" aria-label="Earned trophies" />
            <p className="note" id="pp-trophy-desc" />
          </div>
          <p className="note" id="pp-gl-tip" hidden>No 3D on this device, so this is a flat card. Flip to see the back.</p>
          <p className="note" id="pp-status">Type a .skr name above to make a card.</p>
          <div id="pp-pic-tip" />
          <EditPassport />
        </main>
        <Foot />
      </div>
    </div>
  );
}
