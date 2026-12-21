"use client";

import { useCallback, useEffect, useState } from "react";
import type { Stamp } from "@/app/lib/stampRegistry";

// Stamps: event stamps on the Passport, separate from Trophies. Verified event stamps are read from Solana
// (Helius, through /api/passport/stamps). Community meetup stamps ("by <name>.skr") come from the Solana
// Attestation Service and join the same grid: inked after a check-in, an outlined "visa" while only registered.
// Hiding is device-only for now: the hidden stamp ids are kept in localStorage, per Passport.

const HIDDEN_LS = "skrPassport.stamps.hidden.v1";

type HiddenMap = Record<string, string[]>;
type Loaded = { owner: string; stamps: Stamp[]; failed: boolean };

function readHidden(): HiddenMap {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_LS) || "{}");
    return v && typeof v === "object" ? (v as HiddenMap) : {};
  } catch {
    return {};
  }
}

function writeHidden(map: HiddenMap) {
  try {
    localStorage.setItem(HIDDEN_LS, JSON.stringify(map));
  } catch {
    // Storage blocked: hiding just won't be remembered.
  }
}

type CardStamp = Pick<Stamp, "id" | "source" | "stamp" | "year" | "ink">;
type StampCountDetail = { owner: string; count: number | null; stamps: CardStamp[] };

function tellCard(owner: string, count: number | null, stamps: CardStamp[] = []) {
  const detail: StampCountDetail = { owner, count, stamps };
  (window as Window & { __skrStampCount?: StampCountDetail }).__skrStampCount = detail;
  window.dispatchEvent(new CustomEvent("skr:stampcount", { detail }));
}

function StampInk({ s, muted }: { s: Stamp; muted?: boolean }) {
  const ink = s.source === "community" ? "#bebebe" : s.ink;
  const dash = s.pending ? "6 7" : undefined;
  return (
    <svg className={`pp-stamp-ink${s.pending ? " pending" : ""}`} viewBox="0 0 120 120" aria-hidden="true" style={{ opacity: muted ? 0.35 : s.pending ? 0.7 : 1 }}>
      <circle cx="60" cy="60" r="54" fill="none" stroke={ink} strokeWidth={s.pending ? 3 : 5} strokeDasharray={dash} />
      <circle cx="60" cy="60" r="44" fill="none" stroke={ink} strokeWidth="2" strokeDasharray={dash} />
      <text x="60" y="52" textAnchor="middle" fill={s.pending ? "none" : ink} stroke={s.pending ? ink : undefined} strokeWidth={s.pending ? 0.8 : undefined} className="pp-stamp-l1">{s.stamp[0].toUpperCase()}</text>
      <text x="60" y="70" textAnchor="middle" fill={s.pending ? "none" : ink} stroke={s.pending ? ink : undefined} strokeWidth={s.pending ? 0.8 : undefined} className="pp-stamp-l1">{s.stamp[1].toUpperCase()}</text>
      <text x="60" y="87" textAnchor="middle" fill={ink} className="pp-stamp-l2">{s.pending ? "PENDING" : String(s.year)}</text>
    </svg>
  );
}

function label(s: Stamp) {
  if (s.source !== "community") return "VERIFIED";
  return `by ${s.host ?? "a host"}${s.network === "devnet" ? " · devnet" : ""}`;
}

export default function StampsSection({ owner: fixedOwner }: { owner?: string }) {
  const [searchedOwner, setSearchedOwner] = useState<string | null>(null);
  const owner = fixedOwner ?? searchedOwner;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [hiddenState, setHiddenState] = useState<{ owner: string; ids: string[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  // The card script tells us which Passport is on screen (search pages).
  useEffect(() => {
    if (fixedOwner) return;
    const onPassport = (e: Event) => {
      const d = (e as CustomEvent<{ owner?: string | null }>).detail;
      setSearchedOwner(d?.owner ?? null);
      setOpen(null);
      setShowHidden(false);
    };
    window.addEventListener("skr:passport", onPassport);
    return () => window.removeEventListener("skr:passport", onPassport);
  }, [fixedOwner]);

  useEffect(() => {
    if (!owner) return;
    let dead = false;
    fetch(`/api/passport/stamps?wallet=${encodeURIComponent(owner)}`, { headers: { accept: "application/json" } })
      .then(async (r) => {
        if (!r.ok) throw new Error("unavailable");
        return (await r.json()) as { stamps?: Stamp[] };
      })
      .then((body) => {
        if (!dead) setLoaded({ owner, stamps: Array.isArray(body.stamps) ? body.stamps : [], failed: false });
      })
      .catch(() => {
        if (!dead) setLoaded({ owner, stamps: [], failed: true });
      });
    return () => {
      dead = true;
    };
  }, [owner]);

  const current = loaded && loaded.owner === owner ? loaded : null;
  const stamps = current ? current.stamps : null;
  const failed = current?.failed ?? false;
  const hidden = owner ? (hiddenState?.owner === owner ? hiddenState.ids : readHidden()[owner] ?? []) : [];

  // Keep the card back's Stamps count in step, hidden ones excluded.
  useEffect(() => {
    if (!owner) return;
    if (stamps === null || failed) tellCard(owner, null);
    else {
      // Pending visas (registered, not checked in) show in the grid but don't count as stamps yet.
      const vis = stamps.filter((s) => !hidden.includes(s.id) && !s.pending);
      tellCard(owner, vis.length, vis.map((s) => ({ id: s.id, source: s.source, stamp: s.stamp, year: s.year, ink: s.ink })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, stamps, hidden.join(","), failed]);

  const toggleHide = useCallback(
    (id: string) => {
      if (!owner) return;
      const map = readHidden();
      const cur = new Set(map[owner] ?? []);
      if (cur.has(id)) cur.delete(id);
      else cur.add(id);
      map[owner] = [...cur];
      writeHidden(map);
      setHiddenState({ owner, ids: [...cur] });
    },
    [owner],
  );

  if (!owner) return null;

  const all = stamps ?? [];
  const visible = all.filter((s) => !hidden.includes(s.id));
  const hiddenOnes = all.filter((s) => hidden.includes(s.id));
  const selected = all.find((s) => s.id === open) ?? null;
  const selectedHidden = selected ? hidden.includes(selected.id) : false;

  return (
    <section className="pp-stamps" id="pp-stamps-section" aria-label="Stamps">
      <p className="pp-stamps-label">
        Stamps{stamps !== null && !failed ? <span className="pp-stamps-count"> · {visible.length}</span> : null}
      </p>
      {stamps === null ? (
        <p className="note">Reading Solana…</p>
      ) : failed ? (
        <p className="note">Stamps unavailable right now.</p>
      ) : (
        <>
          {visible.length ? (
            <div className="pp-stamp-grid">
              {visible.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="pp-stamp-tile"
                  aria-pressed={open === s.id}
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                >
                  <StampInk s={s} />
                  <span className={`pp-stamp-tag ${s.source === "community" ? "community" : "verified"}`}>{label(s)}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="pp-stamp-empty">
              <span className="pp-stamp-slot" aria-hidden="true" />
              <span>Your event stamps will land here.</span>
            </div>
          )}
          {selected ? (
            <div className="pp-stamp-detail" id="pp-stamp-detail">
              <p className="pp-stamp-title">
                {selected.title}
                <span className={`pp-stamp-tag ${selected.source === "community" ? "community" : "verified"}`}>{label(selected)}</span>
              </p>
              <p className="note">{selected.detail}</p>
              <div className="pp-stamp-actions">
                {selected.url ? <a href={selected.url}>Open event</a> : null}
                <a href={selected.solscan} target="_blank" rel="noopener noreferrer">View on Solscan</a>
                <button type="button" className="chip" onClick={() => toggleHide(selected.id)}>
                  {selectedHidden ? "Unhide" : "Hide"}
                </button>
              </div>
            </div>
          ) : null}
          {hiddenOnes.length ? (
            <div className="pp-stamp-hidden">
              <button type="button" className="pp-stamp-hidden-toggle" onClick={() => setShowHidden(!showHidden)} aria-expanded={showHidden}>
                Hidden on this device · {hiddenOnes.length}
              </button>
              {showHidden ? (
                <ul className="pp-stamp-hidden-list">
                  {hiddenOnes.map((s) => (
                    <li key={s.id}>
                      <StampInk s={s} muted />
                      <span>{s.title}</span>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          toggleHide(s.id);
                          setOpen(s.id);
                        }}
                      >
                        Unhide
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
