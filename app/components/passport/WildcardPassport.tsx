"use client";

import { useEffect, useRef } from "react";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";
import PassportTutorial from "./PassportTutorial";
import MakeChanges, { PictureTip, type PictureStatus } from "./MakeChanges";

const HOME = "https://www.skr.site";

export type PassportFacts = {
  name: string;
  address: string;
  seeker: boolean;
  liquid: number;
  staked: number;
  yieldEarned: number;
  sol: string;
  picture?: string;
  pictureStatus?: PictureStatus;
  renewalWindow?: boolean;
  wrapped?: boolean;
};

// Locked Passport for a claimed name.skr.site: no search, no editing, no wallet connect.
// The card is the same three.js Passport as /passport, filled only from on-chain facts.
export default function WildcardPassport({ facts }: { facts: PassportFacts }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let dead = false;
    import("./passport.js").then((m) => {
      if (!dead && root.current) cleanup = m.mount(root.current, { locked: true, query: facts.name, data: facts });
    });
    return () => {
      dead = true;
      cleanup?.();
    };
  }, [facts]);
  const activity = `${HOME}/#/skr/${encodeURIComponent(facts.name)}`;
  const solscan = `https://solscan.io/account/${facts.address}`;
  return (
    <div className="ss pp" ref={root}>
      <div className="app">
        <AppNav active="passport" base={HOME} />
        <main>
          <div className="pp-heading">
            <h1 className="pp-title display">{facts.name}</h1>
            <PassportTutorial />
          </div>
          <p className="pp-lede">A read-only Seeker Passport made only from what Solana says about this name. Drag the card to spin, tap it to flip. Nothing to connect, nothing to sign.</p>
          <div className="pp-stage" id="pp-stage" />
          <div className="pp-tools">
            <div className="pp-color-wrap">
              <div className="pp-colors" id="pp-colors" role="group" aria-label="Card color preview" />
              <p className="pp-color-label">Preview only, not saved</p>
            </div>
            <button type="button" className="chip" id="pp-flip">Flip card</button>
          </div>
          <p className="note" id="pp-gl-tip" hidden>This device isn&apos;t showing the 3D card, so you&apos;re seeing a flat version. Flip the card to see the back. You can still read every fact.</p>
          <p className="pp-links">
            <a href={activity}>See their activity in SeekerScan</a>
            <a href={solscan} target="_blank" rel="noopener noreferrer">View on Solscan</a>
          </p>
          <p className="note" id="pp-status">Reading Solana…</p>
          <div id="pp-pic-tip"><PictureTip status={facts.pictureStatus} /></div>
          <MakeChanges
            domain={facts.name}
            followsOwner
            renewalWindow={facts.renewalWindow}
            wrapped={facts.wrapped}
          />
        </main>
        <footer className="ss-foot">
          <span>SKR.site · read-only, never signs</span>
          <span><a href={`${HOME}/privacy`}>Privacy</a> · <a href={`${HOME}/support`}>Support</a> · <a href={`${HOME}/terms`}>Terms</a></span>
        </footer>
      </div>
    </div>
  );
}
