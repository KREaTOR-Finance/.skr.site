"use client";

import { useCallback, useEffect, useState } from "react";
import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./meetups.css";
import AppNav from "../seekerscan/AppNav";
import Foot from "../seekerscan/Foot";
import { meetupsApi, signAndSend, savedDoor, saveDoor, eventLink, sol, walletError, type EventDetails, type MeetupConfig, type Prepared } from "@/app/lib/meetups/client";
import { currentWindow, qrCode, WINDOW_MS, normalizeCode } from "@/app/lib/meetups/codes";
import { doorMessage } from "@/app/lib/meetups/guard";
import { checkInOpen, joinLinkOf, onlineWhereLine } from "@/app/lib/meetups/rules";
import { Countdown, DevnetBadge, TestingNote, JoinLink, LeaveLink, Poster, QrCode, SignSheet, SpotsRing, VisaStamp, fmtWhen, short, useMeetupWallet } from "./parts";
import { chime, stampThud, tick } from "./fx";

type Pending = { kind: "registration" | "checkin"; prepared: Prepared; title: string } | null;

function words(title: string): [string, string] {
  const w = title.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (w.length <= 1) return [w[0]?.slice(0, 10) ?? "Meetup", "Meetup"];
  return [w[0].slice(0, 10), w.slice(1).join(" ").slice(0, 10)];
}

export default function EventPage({ label, slug, initialCode = "" }: { label: string; slug: string; initialCode?: string }) {
  const [cfg, setCfg] = useState<MeetupConfig | null>(null);
  const [d, setD] = useState<EventDetails | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [code, setCode] = useState(() => normalizeCode(initialCode));
  const [tickN, setTickN] = useState(0);
  const [nowSec, setNowSec] = useState(() => Date.now() / 1000);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<Pending>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [visa, setVisa] = useState<"pending" | "inking" | "inked" | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [door, setDoor] = useState<{ doorKey: string; onlineCode: string } | null>(null);
  const { wallet, start, picker, error: wErr } = useMeetupWallet();
  const [shareUrl, setShareUrl] = useState("");
  useEffect(() => {
    setShareUrl(eventLink(label, slug));
  }, [label, slug]);

  const addr = wallet?.address ?? null;
  useEffect(() => {
    meetupsApi.config().then(setCfg).catch(() => setCfg({ enabled: false }));
    const t = setInterval(() => setNowSec(Date.now() / 1000), 15_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!cfg?.enabled) return;
    let dead = false;
    meetupsApi
      .event(label, slug, addr ?? undefined)
      .then((v) => {
        if (dead) return;
        setD(v);
        setMissing(null);
        if (v.me?.checkedIn) setVisa((s) => (s === "inking" ? s : "inked"));
        else if (v.me?.entrant) setVisa((s) => s ?? "pending");
      })
      .catch((e) => !dead && setMissing((e as Error).message));
    return () => {
      dead = true;
    };
  }, [cfg?.enabled, label, slug, addr, tickN]);
  const load = useCallback(() => setTickN((n) => n + 1), []);

  const prepare = async (kind: "registration" | "checkin") => {
    setMsg(null);
    const w = wallet ?? (await start());
    if (!w) return;
    setBusy(true);
    try {
      const prepared = await meetupsApi.prepare({ kind, label, slug, wallet: w.address, code });
      setSheet({ kind, prepared, title: kind === "registration" ? "Register" : "Check in" });
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    if (!sheet || !wallet || !cfg) return;
    setBusy(true);
    try {
      const sent = await signAndSend(sheet.kind, sheet.prepared, wallet, cfg);
      setLastTx(sent.solscan);
      setSheet(null);
      if (sheet.kind === "registration") {
        setVisa("pending");
        chime();
      } else {
        setVisa("inking");
        setTimeout(stampThud, 380);
        setTimeout(() => setVisa("inked"), 1400);
      }
      load();
    } catch (e) {
      setMsg(walletError(e));
    } finally {
      setBusy(false);
    }
  };

  const openDoor = async () => {
    if (!d) return;
    setMsg(null);
    const saved = savedDoor(d.event.address);
    if (saved) {
      setDoor(saved);
      return;
    }
    const w = wallet ?? (await start());
    if (!w) return;
    if (!w.signMessage) {
      setMsg("This wallet can't sign messages. Open the door from the device you created the event on.");
      return;
    }
    setBusy(true);
    try {
      const message = doorMessage(d.event.address, label, slug, Math.floor(Date.now() / 1000));
      const signature = await w.signMessage(message);
      const r = await meetupsApi.door({ wallet: w.address, message, signature });
      saveDoor(d.event.address, r);
      setDoor(r);
      tick();
    } catch (e) {
      setMsg(walletError(e));
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    const url = eventLink(label, slug);
    try {
      if (navigator.share) await navigator.share({ title: d?.event.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setMsg("Link copied.");
      }
    } catch {
      // cancelled
    }
  };

  const copyShare = async () => {
    const url = eventLink(label, slug);
    try {
      await navigator.clipboard.writeText(url);
      setMsg("Link copied. Post this link, not the X Space link.");
    } catch {
      setMsg("Couldn't copy. Select the link and copy it.");
    }
  };

  const e = d?.event;
  const me = d?.me;
  const open = e ? checkInOpen(e.starts, e.ends, nowSec) : false;
  const ended = e ? e.ends < nowSec : false;
  const appLink = `skrsite://m/${label}/${slug}${code ? `?c=${code}` : ""}`;
  const join = e ? joinLinkOf(e) : null;
  const otherLinks = e ? e.links.filter((l) => l !== join) : [];

  return (
    <div className="ss mx">
      <div className="app">
        <AppNav active="meetups" />
        <main className="mx-main">
          {cfg && !cfg.enabled ? (
            <div className="mx-empty">
              <h1 className="display">Meetups are coming</h1>
              <p className="note">Host a meetup is in a devnet test round and isn&apos;t switched on here yet.</p>
            </div>
          ) : missing ? (
            <div className="mx-empty">
              <h1 className="display">No event here</h1>
              <p className="note">{missing}</p>
              <a className="chip" href="/meetups">Meetups</a>
            </div>
          ) : !e || !d ? (
            <div className="mx-empty"><p className="note">Reading devnet…</p></div>
          ) : (
            <>
              <div className="mx-toprow">
                <DevnetBadge />
                <a className="mx-openapp" href={appLink}>Open in app</a>
              </div>
              <TestingNote />
              <div className="mx-share">
                <p className="mx-share-label">Link to share</p>
                <p className="mx-share-url mono">{shareUrl || `/${label}/${slug}`}</p>
                <p className="note">Post this link on X. Guests land here on SKR.site, then use Join to open the Space.</p>
                <div className="mx-share-actions">
                  <button type="button" className="chip" onClick={copyShare}>Copy</button>
                  <button type="button" className="chip" onClick={share}>Share</button>
                  </div>
              </div>
              {d.hidden ? <p className="mx-warn">This event was hidden after a report.</p> : null}
              <Poster title={e.title} label={e.label} starts={e.starts} ends={e.ends} place={e.place} online={e.online} flyer={e.flyer} cap={e.cap} />
              <h1 className="mx-title display">{e.title}</h1>
              <p className="mx-when mono">{fmtWhen(e.starts, e.ends)}</p>
              <p className="mx-where">{e.online ? onlineWhereLine(e) : e.place}</p>
              <div className="mx-host">
                <span>by <b>{d.host.label}.skr</b></span>
                <span className="mono">{d.host.hosted} hosted · {d.host.real} with check-ins</span>
              </div>
              <div className="mx-stats">
                <Countdown starts={e.starts} ends={e.ends} />
                <SpotsRing cap={e.cap} taken={d.registered} />
              </div>
              <p className="mx-checked mono">{d.checkedIn} checked in</p>

              {visa ? <VisaStamp state={visa} words={words(e.title)} label={e.label} entrant={me?.entrant} year={new Date(e.starts * 1000).getFullYear()} /> : null}

              <div className="mx-actions">
                {me?.isHost ? (
                  <button type="button" className="mx-cta" disabled={busy} onClick={openDoor}>{e.online ? "Show check-in code" : "Open the door"}</button>
                ) : null}
                {!me || (!me.entrant && !me.isHost) ? (
                  ended ? <p className="note">This event has ended.</p> : d.spotsLeft === 0 && !me?.entrant ? <p className="note">This event is full.</p> : (
                    <>
                      {!wallet ? <p className="note">Connect so you can host, register, or check in. Only your public address is shared. Nothing is signed or moved until you approve it.</p> : null}
                      <button type="button" className="mx-cta" disabled={busy} onClick={() => prepare("registration")}>{wallet ? "Register" : "Connect wallet to register"}</button>
                    </>
                  )
                ) : null}
                {me?.entrant && !me.checkedIn ? (
                  <div className="mx-checkin">
                    <label className="mx-code">
                      <span>{e.online ? "Check-in code from the host" : "Scan the host's QR, or type the code under it"}</span>
                      <input className="mono" value={code} onChange={(ev) => setCode(normalizeCode(ev.target.value))} maxLength={8} placeholder={e.online ? "ABC123" : "ABCD2345"} autoCapitalize="characters" />
                    </label>
                    <button type="button" className="mx-cta" disabled={busy || !open || !code} onClick={() => prepare("checkin")}>{open ? "Check in" : "Check-in opens 2h before"}</button>
                  </div>
                ) : null}
                {me?.checkedIn ? <a className="mx-cta ghost" href={`/passport?q=${wallet?.address ?? ""}`}>See it on your Passport</a> : null}
              </div>
              {wErr || msg ? <p className="mx-msg">{wErr || msg}</p> : null}
              {lastTx ? <p className="note"><a href={lastTx} target="_blank" rel="noopener noreferrer">View on Solscan (devnet)</a></p> : null}

              {e.about ? <p className="mx-about">{e.about}</p> : null}
              {join ? <JoinLink href={join} /> : null}
              {otherLinks.length ? <div className="mx-links">{otherLinks.map((l) => <LeaveLink key={l} href={l} />)}</div> : null}

              <div className="mx-fine">
                <a href={e.solscan} target="_blank" rel="noopener noreferrer">Event record on Solscan</a>
                <a href={`mailto:${cfg?.takedown ?? "support@skr.site"}?subject=${encodeURIComponent(`Report event ${label}.skr/${slug}`)}`}>Report</a>
                <span>Posted by {d.host.label}.skr ({short(d.host.wallet)}), who is responsible for it. Free entry; SKR.site never handles money. SKR.site shares the event and records your attendance stamp; the meetup happens at the host&apos;s own link or venue.</span>
              </div>
            </>
          )}
        </main>
        <Foot />
      </div>
      {picker}
      {sheet ? (
        <SignSheet
          title={sheet.title}
          lines={sheet.prepared.summary}
          rentSol={sol(sheet.prepared.rentLamports)} feeSol={sol(sheet.prepared.feeLamports)} costSol={sol(sheet.prepared.rentLamports + sheet.prepared.feeLamports)}
          walletSol={sol(sheet.prepared.walletLamports)}
          busy={busy}
          onApprove={approve}
          onCancel={() => setSheet(null)}
        />
      ) : null}
      {door && e && d ? <DoorScreen online={e.online} doorKey={door.doorKey} onlineCode={door.onlineCode} link={eventLink(label, slug)} title={e.title} label={label} slug={slug} onClose={() => setDoor(null)} /> : null}
    </div>
  );
}

function DoorScreen(props: { online: boolean; doorKey: string; onlineCode: string; link: string; title: string; label: string; slug: string; onClose: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let dead = false;
    const poll = () => meetupsApi.event(props.label, props.slug).then((v) => !dead && setCount(v.checkedIn)).catch(() => {});
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [props.label, props.slug]);
  const w = currentWindow(now);
  const code = qrCode(props.doorKey, w);
  const left = 1 - (now % WINDOW_MS) / WINDOW_MS;
  return (
    <div className="mx-door">
      <button type="button" className="mx-door-close" onClick={props.onClose} aria-label="Close the door screen">×</button>
      <p className="mx-door-title display">{props.title}</p>
      {props.online ? (
        <>
          <p className="note">Read this out in your call. Guests type it on the event page.</p>
          <p className="mx-door-code big mono">{props.onlineCode}</p>
        </>
      ) : (
        <>
          <div className="mx-door-qr">
            <QrCode text={`${props.link}?c=${code}`} size={300} />
            <svg className="mx-door-ring" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="48" strokeDasharray={301.6} strokeDashoffset={301.6 * (1 - left)} />
            </svg>
          </div>
          <p className="mx-door-code mono">{code.slice(0, 4)} {code.slice(4)}</p>
          <p className="note">Guests scan with their phone camera. The code changes every 30 seconds.</p>
        </>
      )}
      <p className="mx-door-count mono">{count ?? "–"} checked in</p>
    </div>
  );
}
