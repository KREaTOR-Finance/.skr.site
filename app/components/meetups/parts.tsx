"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Wallet } from "@wallet-standard/base";
import { create as createQr } from "qrcode";
import { onWalletsChange } from "@/app/lib/editWallet";
import { connectMeetupWallet, meetupWallets, prepareMeetupWallets, type MeetupWallet } from "@/app/lib/meetups/wallet";
import { flyerUrl, joinLabel, linkDomain, whereKindOf } from "@/app/lib/meetups/rules";
import { walletError } from "@/app/lib/meetups/client";
import { tick } from "./fx";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
export { short };

export function fmtWhen(starts: number, ends: number): string {
  const s = new Date(starts * 1000);
  const e = new Date(ends * 1000);
  const day = s.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} · ${t(s)}–${t(e)}`;
}

/** The event as a 3D poster: tilts with the pointer or the phone, flyer or a generated design underneath. */
export function Poster(props: { title: string; label: string; starts: number; ends: number; place: string; online: boolean; flyer?: string; cap?: number; small?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: -6, y: 10 });
  useEffect(() => {
    if (props.small) return;
    let raf = 0;
    const set = (x: number, y: number) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTilt({ x: Math.max(-16, Math.min(16, x)), y: Math.max(-18, Math.min(18, y)) }));
    };
    const onMove = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      set(((e.clientY - r.top) / r.height - 0.5) * -20, ((e.clientX - r.left) / r.width - 0.5) * 24);
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      set((e.beta - 45) * -0.35, e.gamma * 0.5);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("deviceorientation", onTilt);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("deviceorientation", onTilt);
      cancelAnimationFrame(raf);
    };
  }, [props.small]);
  const img = props.flyer ? flyerUrl(props.flyer) : null;
  const d = new Date(props.starts * 1000);
  return (
    <div className={`mx-poster-stage${props.small ? " small" : ""}`} ref={ref}>
      <div className="mx-poster" style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="mx-poster-img" src={img} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="mx-poster-art" aria-hidden="true">
            <span className="mx-ring r1" />
            <span className="mx-ring r2" />
            <span className="mx-ring r3" />
          </div>
        )}
        <div className="mx-poster-sheen" style={{ backgroundPosition: `${50 + tilt.y * 2}% ${50 + tilt.x * 2}%` }} />
        <div className="mx-poster-text">
          <span className="mx-poster-kicker">COMMUNITY MEETUP</span>
          <span className="mx-poster-title display">{props.title || "Your meetup"}</span>
          <span className="mx-poster-meta mono">
            {d.toLocaleDateString(undefined, { month: "short", day: "numeric" }).toUpperCase()} · {d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
          </span>
          <span className="mx-poster-place">{props.online ? "Online" : props.place || "City or venue"}</span>
          <span className="mx-poster-host">by {props.label}.skr</span>
        </div>
        <div className="mx-poster-edge" />
      </div>
    </div>
  );
}

function pad(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}
/** Flip-digit countdown to the start; "Live now" during, "Ended" after. */
export function Countdown({ starts, ends }: { starts: number; ends: number }) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(t);
  }, []);
  if (now >= ends) return <div className="mx-count ended"><span className="mx-live">Ended</span></div>;
  if (now >= starts) return <div className="mx-count live"><span className="mx-live"><i />Live now</span></div>;
  let s = Math.floor(starts - now);
  const dd = Math.floor(s / 86400);
  s -= dd * 86400;
  const hh = Math.floor(s / 3600);
  s -= hh * 3600;
  const mm = Math.floor(s / 60);
  const ss = s - mm * 60;
  const cell = (v: string, k: string) => (
    <div className="mx-flip" key={k}>
      <span className="mono" key={v}>{v}</span>
      <em>{k}</em>
    </div>
  );
  return (
    <div className="mx-count" aria-label="Time until it starts">
      {cell(pad(dd), "days")}
      {cell(pad(hh), "hrs")}
      {cell(pad(mm), "min")}
      {cell(pad(ss), "sec")}
    </div>
  );
}

/** "38 of 50 spots left" as a ring that fills as people register. */
export function SpotsRing({ cap, taken }: { cap: number; taken: number }) {
  const left = Math.max(0, cap - taken);
  const r = 42;
  const c = 2 * Math.PI * r;
  const frac = cap ? Math.min(1, taken / cap) : 0;
  return (
    <div className="mx-spots">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="track" />
        <circle cx="50" cy="50" r={r} className="fill" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <div className="mx-spots-num">
        <b className="mono">{left}</b>
        <span>of {cap} spots left</span>
      </div>
    </div>
  );
}

/** The visa stamp: outlined while pending, slams down in chrome ink when checked in. */
export function VisaStamp({ state, words, label, entrant, year }: { state: "pending" | "inking" | "inked"; words: [string, string]; label: string; entrant?: number | null; year: number }) {
  const ink = "#bebebe";
  const pending = state === "pending";
  return (
    <div className={`mx-visa ${state}`}>
      <div className="mx-visa-page">
        <span className="mx-visa-head mono">VISA · {label.toUpperCase()}.SKR</span>
        <svg className="mx-visa-stamp" viewBox="0 0 160 160" aria-hidden="true">
          <circle cx="80" cy="80" r="72" fill="none" stroke={ink} strokeWidth={pending ? 3 : 7} strokeDasharray={pending ? "8 9" : undefined} />
          <circle cx="80" cy="80" r="58" fill="none" stroke={ink} strokeWidth="2.5" strokeDasharray={pending ? "4 6" : undefined} />
          <text x="80" y="68" textAnchor="middle" className="mx-visa-l1" fill={pending ? "none" : ink} stroke={pending ? ink : "none"} strokeWidth="1">{words[0].toUpperCase()}</text>
          <text x="80" y="92" textAnchor="middle" className="mx-visa-l1" fill={pending ? "none" : ink} stroke={pending ? ink : "none"} strokeWidth="1">{words[1].toUpperCase()}</text>
          <text x="80" y="114" textAnchor="middle" className="mx-visa-l2" fill={ink}>{pending ? `PENDING · #${entrant ?? "–"}` : `${year} · ON-CHAIN`}</text>
        </svg>
        {state !== "pending" ? <span className="mx-visa-splat" aria-hidden="true" /> : null}
      </div>
    </div>
  );
}

/** A QR code drawn as SVG (qrcode's encoder; nothing is sent anywhere). */
export function QrCode({ text, size = 280 }: { text: string; size?: number }) {
  const path = useMemo(() => {
    const q = createQr(text, { errorCorrectionLevel: "M" });
    const n = q.modules.size;
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.modules.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
    return { d, n: n + 4 };
  }, [text]);
  return (
    <svg className="mx-qr" width={size} height={size} viewBox={`0 0 ${path.n} ${path.n}`} shapeRendering="crispEdges" role="img" aria-label="Check-in QR code">
      <rect width={path.n} height={path.n} fill="#fff" />
      <path d={path.d} fill="#0a0a0a" />
    </svg>
  );
}

/** Wallet connect for meetups (devnet). Lists Mobile Wallet Adapter first, like Passport editing. */
export function useMeetupWallet() {
  const [wallet, setWallet] = useState<MeetupWallet | null>(null);
  const [list, setList] = useState<Wallet[]>([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    prepareMeetupWallets();
    const refresh = () => setList(meetupWallets());
    refresh();
    return onWalletsChange(refresh);
  }, []);
  const connect = useCallback(async (w: Wallet) => {
    setError(null);
    try {
      const mw = await connectMeetupWallet(w);
      setWallet(mw);
      setPicking(false);
      tick();
      return mw;
    } catch (e) {
      setError(walletError(e));
      return null;
    }
  }, []);
  const start = useCallback(async () => {
    setError(null);
    const l = meetupWallets();
    setList(l);
    if (l.length === 1) return connect(l[0]);
    if (!l.length) setError("No Solana wallet found. On a Seeker, open this page in Chrome; Seed Vault appears through Mobile Wallet Adapter.");
    else setPicking(true);
    return null;
  }, [connect]);
  const picker = picking ? (
    <div className="mx-sheet-back" onClick={() => setPicking(false)}>
      <div className="mx-sheet" onClick={(e) => e.stopPropagation()}>
        <p className="mx-sheet-title display">Choose a wallet</p>
        <p className="note">Devnet test round. Switch your wallet to devnet first.</p>
        {list.map((w) => (
          <button key={w.name} type="button" className="mx-wallet" onClick={() => connect(w)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {w.icon ? <img src={w.icon} alt="" /> : null}
            <span>{w.name}</span>
          </button>
        ))}
      </div>
    </div>
  ) : null;
  return { wallet, start, picker, error, setError };
}

/** A confirm sheet that says, in plain words, what the wallet will sign and what it costs. */
export function SignSheet(props: { title: string; lines: string[]; rentSol: string; feeSol: string; costSol: string; walletSol?: string; busy: boolean; onApprove: () => void; onCancel: () => void }) {
  return (
    <div className="mx-sheet-back" onClick={props.busy ? undefined : props.onCancel}>
      <div className="mx-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Transaction: ${props.title}`}>
        <p className="mx-tx-label mono">TRANSACTION</p>
        <p className="mx-sheet-title display">{props.title}</p>
        <ul className="mx-sheet-lines">
          {props.lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
        <div className="mx-sheet-cost mx-sheet-fees">
          <div><span>Record deposit (rent)</span><b className="mono">{props.rentSol} devnet SOL</b></div>
          <div><span>Network fee</span><b className="mono">{props.feeSol} devnet SOL</b></div>
          <div className="mx-fee-total"><span>Total</span><b className="mono">{props.costSol} devnet SOL</b></div>
        </div>
        <p className="note">Small fee: Solana keeps a small deposit, called rent, in the record&apos;s own account so the record can stay on the chain. It is not paid to SKR.site or to anyone else. The network fee is the small cost of writing it. This testing round uses free devnet test SOL, not real SOL.</p>
        {props.walletSol ? <p className="note">Wallet has {props.walletSol} devnet SOL.</p> : null}
        <p className="note">Checked: only the Solana Attestation Service, one record about your wallet. No transfers.</p>
        <div className="mx-sheet-actions">
          <button type="button" className="chip" disabled={props.busy} onClick={props.onCancel}>Cancel</button>
          <button type="button" className="mx-cta" disabled={props.busy} onClick={props.onApprove}>{props.busy ? "Waiting for wallet…" : "Approve in wallet"}</button>
        </div>
      </div>
    </div>
  );
}

/** Outbound link: shows the real domain, and asks before leaving SKR.site. */
export function LeaveLink({ href }: { href: string }) {
  const [ask, setAsk] = useState(false);
  const domain = linkDomain(href);
  return (
    <>
      <button type="button" className="mx-link" onClick={() => setAsk(true)}>
        <span className="mono">{whereKindOf(href) === "cherry" ? "Cherry room · " + domain : domain}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      {ask ? (
        <div className="mx-sheet-back" onClick={() => setAsk(false)}>
          <div className="mx-sheet" onClick={(e) => e.stopPropagation()}>
            <p className="mx-sheet-title display">Leaving SKR.site</p>
            <p>This link goes to <b className="mono">{domain}</b>, added by the host. SKR.site didn&apos;t check it.</p>
            <p className="note">Never enter a seed phrase, and never connect your wallet to a site you don&apos;t trust.</p>
            <p className="mono mx-full-url">{href}</p>
            <div className="mx-sheet-actions">
              <button type="button" className="chip" onClick={() => setAsk(false)}>Stay</button>
              <a className="mx-cta" href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={() => setAsk(false)}>Open {domain}</a>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function DevnetBadge() {
  return <span className="mx-devnet mono">DEVNET TEST</span>;
}

export function TestingNote() {
  return <p className="mx-testing">Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</p>;
}

/** Online meetup: the Join button. Opens the host's Where link only after a "Leaving SKR.site" check that shows the real domain. */
export function JoinLink({ href }: { href: string }) {
  const [ask, setAsk] = useState(false);
  const domain = linkDomain(href);
  const label = joinLabel(href);
  return (
    <div className="mx-join">
      <button type="button" className="mx-cta ghost mx-join-btn" onClick={() => setAsk(true)}>
        <span>{label}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </button>
      <p className="mx-join-domain">Opens <b className="mono">{domain}</b> · added by the host</p>
      {ask ? (
        <div className="mx-sheet-back" onClick={() => setAsk(false)}>
          <div className="mx-sheet" onClick={(e) => e.stopPropagation()}>
            <p className="mx-sheet-title display">Leaving SKR.site</p>
            <p>This link goes to <b className="mono">{domain}</b>, added by the host. SKR.site didn&apos;t check it.</p>
            <p className="note">Never enter a seed phrase, and never connect your wallet to a site you don&apos;t trust.</p>
            <p className="mono mx-full-url">{href}</p>
            <div className="mx-sheet-actions">
              <button type="button" className="chip" onClick={() => setAsk(false)}>Stay</button>
              <a className="mx-cta" href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={() => setAsk(false)}>Open {domain}</a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
