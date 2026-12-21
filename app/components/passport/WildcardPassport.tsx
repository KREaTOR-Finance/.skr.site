"use client";

import { useEffect, useRef } from "react";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import PassportTutorial from "./PassportTutorial";
import EditPassport, { PictureTip, type PictureStatus } from "./EditPassport";
import type { Earned } from "@/app/lib/passportEarned";
import StampsSection from "./StampsSection";
import StakingPanel from "../eco/StakingPanel";

const HOME = "https://www.skr.site";

export type PassportFacts = {
  name: string;
  address: string;
  sgt: boolean;
  liquid: number;
  staked: number;
  yieldEarned: number;
  sol: string;
  picture?: string;
  pictureStatus?: PictureStatus;
  earned?: Earned[];
};

// Locked Passport for a claimed name.skr.site: no search. Browsing is read-only; the owner can open
// Edit this Passport, which is the only place a wallet is ever asked for.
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
            <h1 className="pp-title display" style={{ fontSize: Math.round(Math.max(15, Math.min(30, 320 / (facts.name.length * 0.92)))), overflowWrap: "anywhere" }}>{facts.name}</h1>
            <PassportTutorial />
          </div>
          <p className="pp-lede">A read-only Seeker Passport made only from what Solana says about this name. Drag the card to spin, tap it to flip. Stamps and trophies are earned only, from on-chain facts. Browsing is read-only; the owner can edit the picture and socials below.</p>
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
          <StampsSection owner={facts.address} />
          <p className="note" id="pp-gl-tip" hidden>This device isn&apos;t showing the 3D card, so you&apos;re seeing a flat version. Flip the card to see the back. You can still read every fact.</p>
          <p className="pp-links">
            <a href={activity}>See their activity in SeekerScan</a>
            <a href={solscan} target="_blank" rel="noopener noreferrer">View on Solscan</a>
          </p>
          <p className="note" id="pp-status">Reading Solana…</p>
          <div id="pp-pic-tip"><PictureTip status={facts.pictureStatus} /></div>
          <StakingPanel wallet={facts.address} />
          <EditPassport domain={facts.name} />
        </main>
        <Foot base={HOME} />
      </div>
    </div>
  );
}
