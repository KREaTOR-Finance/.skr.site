"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./meetups.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import { meetupsApi, signAndSend, saveDoor, sol, walletError, type MeetupConfig, type Prepared } from "@/app/lib/meetups/client";
import { draftProblems, slugify, LIMITS, WHERE_CHOICES, whereProblem, type EventDraft, type WhereKind } from "@/app/lib/meetups/rules";
import { DevnetBadge, Poster, SignSheet, TestingNote, useMeetupWallet } from "./parts";
import { chime } from "./fx";

function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function CreateEvent() {
  const [cfg, setCfg] = useState<MeetupConfig | null>(null);
  const [hostAs, setHostAs] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slugTyped, setSlugTyped] = useState<string | null>(null);
  const [when, setWhen] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    d.setMinutes(0, 0, 0);
    d.setHours(18);
    return localInput(d);
  });
  const [hours, setHours] = useState(3);
  const [cap, setCap] = useState(30);
  const [online, setOnline] = useState(true); // online first
  const [place, setPlace] = useState("");
  const [about, setAbout] = useState("");
  const [link1, setLink1] = useState("");
  const [link2, setLink2] = useState("");
  const [whereKind, setWhereKind] = useState<WhereKind>("space");
  const [where, setWhere] = useState("");
  const [flyer, setFlyer] = useState("");
  const [sheet, setSheet] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const { wallet, start, picker, error } = useMeetupWallet();

  useEffect(() => {
    meetupsApi.config().then(setCfg).catch(() => setCfg({ enabled: false }));
  }, []);
  useEffect(() => {
    if (wallet) meetupsApi.mine(wallet.address).then((m) => setHostAs(m.hostAs)).catch((e) => setMsg((e as Error).message));
  }, [wallet]);
  const slug = slugTyped ?? slugify(title);
  const router = useRouter();

  const draft: EventDraft = useMemo(() => {
    const starts = Math.floor(new Date(when).getTime() / 1000);
    return { title, slug, starts, ends: starts + hours * 3600, cap, online, place, about, links: online ? [where, link2].map((l) => l.trim()).filter(Boolean) : [link1, link2].filter((l) => l.trim()), flyer };
  }, [title, slug, when, hours, cap, online, place, about, link1, link2, where, flyer]);
  const whereIssue = online ? whereProblem(whereKind, where) : null;
  const problems = [...draftProblems(draft), ...(whereIssue ? [whereIssue] : [])];

  const publish = async () => {
    setMsg(null);
    const w = wallet ?? (await start());
    if (!w || !hostAs) return;
    setBusy(true);
    try {
      setSheet(await meetupsApi.prepare({ kind: "event", label: hostAs, wallet: w.address, draft }));
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const approve = async () => {
    if (!sheet || !wallet || !cfg || !hostAs) return;
    setBusy(true);
    try {
      const sent = await signAndSend("event", sheet, wallet, cfg);
      if (sent.doorKey && sent.onlineCode) saveDoor(sent.attestation, { doorKey: sent.doorKey, onlineCode: sent.onlineCode });
      chime();
      router.push(`/m/${hostAs}/${slug}`);
    } catch (e) {
      setMsg(walletError(e));
      setBusy(false);
    }
  };

  return (
    <div className="ss mx">
      <div className="app">
        <AppNav active="meetups" />
        <main className="mx-main">
          <div className="mx-toprow"><DevnetBadge /></div>
          <TestingNote />
          <Poster title={title} label={hostAs ?? "you"} starts={Number.isFinite(draft.starts) ? draft.starts : 0} ends={draft.ends} place={place} online={online} flyer={flyer} />
          <h1 className="mx-title display">New meetup</h1>
          <p className="mx-lede">Share your meetup and give guests a specialized attendance stamp. The event happens at your own link or venue — SKR.site holds the page and the ticket stub.</p>
          {!wallet ? (
            <button type="button" className="mx-cta" onClick={() => start()} disabled={!cfg?.enabled}>Connect the wallet that owns your .skr name</button>
          ) : hostAs === null ? (
            <p className="note">Checking your .skr name…</p>
          ) : null}
          <div className="mx-form">
            <label><span>Name</span><input value={title} maxLength={LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder="Seeker Space tonight" /></label>
            <label><span>Link</span>
              <div className="mx-slug mono"><em>{hostAs ?? "name"}.skr.site/</em><input value={slug} maxLength={40} onChange={(e) => setSlugTyped(e.target.value.toLowerCase())} /></div>
            </label>
            <div className="mx-row">
              <label><span>Starts</span><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
              <label><span>Hours</span><input type="number" min={1} max={72} value={hours} onChange={(e) => setHours(Math.max(1, Math.min(72, Number(e.target.value) || 1)))} /></label>
            </div>
            <label><span>Spots</span>
              <div className="mx-stepper">
                <button type="button" onClick={() => setCap(Math.max(LIMITS.capMin, cap - 5))}>−</button>
                <b className="mono">{cap}</b>
                <button type="button" onClick={() => setCap(Math.min(LIMITS.capMax, cap + 5))}>+</button>
              </div>
            </label>
            <div className="mx-toggle" role="group" aria-label="Where">
              <button type="button" aria-pressed={!online} onClick={() => setOnline(false)}>In person</button>
              <button type="button" aria-pressed={online} onClick={() => setOnline(true)}>Online</button>
            </div>
            {!online ? <label><span>City or venue</span><input value={place} maxLength={LIMITS.place} onChange={(e) => setPlace(e.target.value)} placeholder="Denver, CO" /></label> : (
              <>
                <p className="note">Online: you&apos;ll get a check-in code to read out in your call. The code is what earns the stamp.</p>
                <div className="mx-where-pick">
                  <span className="mx-where-label">Where</span>
                  <div className="mx-where-opts" role="group" aria-label="Where guests join">
                    {WHERE_CHOICES.map((c) => (
                      <button key={c.kind} type="button" aria-pressed={whereKind === c.kind} onClick={() => setWhereKind(c.kind)}>{c.label}</button>
                    ))}
                  </div>
                  <input value={where} maxLength={LIMITS.link} onChange={(e) => setWhere(e.target.value)} placeholder={WHERE_CHOICES.find((c) => c.kind === whereKind)?.placeholder} inputMode="url" autoCapitalize="none" aria-label="Where link" />
                  <p className="note">Guests see a Join button on the event page, with the real site name next to it.</p>
                </div>
              </>
            )}
            <label><span>About <em>{about.length}/{LIMITS.about}</em></span><textarea value={about} maxLength={LIMITS.about} onChange={(e) => setAbout(e.target.value)} rows={3} /></label>
            {online ? (
              <label><span>Cherry room or other extra link (optional)</span><input value={link2} onChange={(e) => setLink2(e.target.value)} placeholder="https://chat.cherry.fun/@…" /></label>
            ) : (
              <label><span>Links (optional, https)</span><input value={link1} onChange={(e) => setLink1(e.target.value)} placeholder="https://lu.ma/…" /><input value={link2} onChange={(e) => setLink2(e.target.value)} placeholder="https://…" /></label>
            )}
            <label><span>Flyer image link (optional)</span><input value={flyer} onChange={(e) => setFlyer(e.target.value)} placeholder="https://… .jpg, ipfs:// or ar://" /></label>
            <label className="mx-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>I&apos;m responsible for what I post. Free entry, no scams, no wallet prompts. SKR.site can hide reported events.</span></label>
          </div>
          {title && problems.length ? <p className="mx-msg">{problems[0]}</p> : null}
          <button type="button" className="mx-cta" disabled={busy || !wallet || !hostAs || !agree || problems.length > 0} onClick={publish}>
            {busy ? "Checking…" : "Publish · sign with wallet"}
          </button>
          {error || msg ? <p className="mx-msg">{error || msg}</p> : null}
          <p className="note">Publishing writes one record on devnet, signed and paid for by your wallet. It&apos;s public and stays on-chain.</p>
        </main>
        <Foot />
      </div>
      {picker}
      {sheet ? (
        <SignSheet title="Publish event" lines={sheet.summary} rentSol={sol(sheet.rentLamports)} feeSol={sol(sheet.feeLamports)} costSol={sol(sheet.rentLamports + sheet.feeLamports)} walletSol={sol(sheet.walletLamports)} busy={busy} onApprove={approve} onCancel={() => setSheet(null)} />
      ) : null}
    </div>
  );
}
