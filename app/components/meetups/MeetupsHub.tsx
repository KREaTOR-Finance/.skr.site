"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./meetups.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import { meetupsApi, type MeetupConfig, type Mine } from "@/app/lib/meetups/client";
import { DevnetBadge, Poster, TestingNote, fmtWhen, useMeetupWallet } from "./parts";

export default function MeetupsHub() {
  const [cfg, setCfg] = useState<MeetupConfig | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const { wallet, start, picker, error } = useMeetupWallet();
  const router = useRouter();

  useEffect(() => {
    meetupsApi.config().then(setCfg).catch(() => setCfg({ enabled: false }));
  }, []);
  useEffect(() => {
    if (!wallet) return;
    meetupsApi.mine(wallet.address).then(setMine).catch((e) => setErr((e as Error).message));
  }, [wallet]);

  const go = () => {
    const v = link.trim();
    const m = /([a-z0-9-]{1,63})\.skr\.site\/([a-z0-9-]{3,40})/i.exec(v) || /\/m\/([a-z0-9-]{1,63})\/([a-z0-9-]{3,40})/i.exec(v) || /^([a-z0-9-]{1,63})(?:\.skr)?\/([a-z0-9-]{3,40})$/i.exec(v);
    if (m) router.push(`/m/${m[1].toLowerCase()}/${m[2].toLowerCase()}`);
    else setErr("Paste an event link like name.skr.site/event-name.");
  };

  return (
    <div className="ss mx">
      <div className="app">
        <AppNav active="meetups" />
        <main className="mx-main">
          <div className="mx-toprow"><DevnetBadge /></div>
          <TestingNote />
          <h1 className="mx-hero display">Seeker event Passport</h1>
          <p className="mx-lede">The ticket-stub holder for active Seeker members, in person and online. Share your meetup, check in, and keep the specialized stamp on your Passport.</p>
          <p className="note">SKR.site does not host the call or the room — your event happens at the host&apos;s own link or venue. We&apos;re how you share the meetup and record attendance and highlights.</p>
          {cfg && !cfg.enabled ? <p className="note">Meetups aren&apos;t switched on here yet.</p> : null}
          <div className="mx-steps">
            <div><b className="mono">1</b><span>Create</span></div>
            <div><b className="mono">2</b><span>Register</span><i>pending visa</i></div>
            <div><b className="mono">3</b><span>Check in</span><i>stamp inks</i></div>
          </div>
          {!wallet ? (
            <>
              <p className="note">Connect so you can host, register, or check in. Only your public address is shared. Nothing is signed or moved until you approve it.</p>
              <button type="button" className="mx-cta" onClick={() => start()} disabled={!cfg?.enabled}>Connect wallet</button>
            </>
          ) : (
            <>
              {mine?.hostAs ? (
                <a className="mx-cta" href="/meetups/new">Create an event as {mine.hostAs}.skr</a>
              ) : mine ? (
                <p className="note">Hosting needs a .skr name in this wallet. You can still register for events.</p>
              ) : (
                <p className="note">Reading devnet…</p>
              )}
              {mine?.hosting.length ? <h2 className="mx-h2 display">Hosting</h2> : null}
              <div className="mx-cards">
                {mine?.hosting.map((e) => (
                  <a key={e.address} className="mx-card" href={`/m/${e.label}/${e.slug}`}>
                    <Poster small title={e.title} label={e.label} starts={e.starts} ends={e.ends} place={e.place} online={e.online} flyer={e.flyer} />
                    <span className="mx-card-t">{e.title}</span>
                    <span className="mono note">{fmtWhen(e.starts, e.ends)}</span>
                  </a>
                ))}
              </div>
              {mine?.going.length ? <h2 className="mx-h2 display">Going</h2> : null}
              <div className="mx-cards">
                {mine?.going.map((e) => (
                  <a key={e.address} className="mx-card" href={`/m/${e.label}/${e.slug}`}>
                    <Poster small title={e.title} label={e.label} starts={e.starts} ends={e.ends} place={e.place} online={e.online} flyer={e.flyer} />
                    <span className="mx-card-t">{e.title}</span>
                    <span className="mono note">{e.checkedIn ? "Inked" : `Visa #${e.entrant} · pending`}</span>
                  </a>
                ))}
              </div>
            </>
          )}
          <div className="mx-find">
            <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="Paste an event link" spellCheck={false} autoCapitalize="off" />
            <button type="button" className="chip" onClick={go}>Open</button>
          </div>
          {error || err ? <p className="mx-msg">{error || err}</p> : null}
          <p className="note mx-fine-1">Round 1 runs on Solana devnet with free test SOL. Each record costs a small rent in devnet SOL, paid by the person who signs it. Entry is free and SKR.site never handles money.</p>
        </main>
        <Foot />
      </div>
      {picker}
    </div>
  );
}
