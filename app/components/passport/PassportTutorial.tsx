"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { ALLDOMAINS_URL, TUTORIAL_KEY } from "./constants";

const STEPS = [
  {
    kicker: "1 of 4",
    title: "What you're looking at",
    body: "This is a Seeker Passport. The front shows the .skr name, the wallet that owns it, and a picture if one is set. The chips, stamps and trophies are earned only from what Solana says: holding a Seeker Genesis Token, owning a .skr name, holding SKR, or staking SKR. Nobody grants them by hand. Drag the card to spin, tap it to flip, and watch stamps land on the back and trophies fill the shelf.",
  },
  {
    kicker: "2 of 4",
    title: "Where this comes from",
    body: "Every fact is read from Solana. The name and picture come from AllDomains records. Balances and the Seeker Genesis Token check are read through skr.site's servers. Nothing is typed in by hand, and this page never asks you to connect a wallet or sign. Use View on Solscan or See their activity in SeekerScan to check the same facts on the explorer.",
  },
  {
    kicker: "3 of 4",
    title: "Make changes",
    body: "The one change you can make today is the profile picture. On AllDomains, open the wallet that owns this name, go to your profile, tap Records under the name, and set the Pic record to a public https:// image URL, or an ipfs:// or ar:// link. Come back and refresh — it usually shows up within a few seconds. Color and badge choices aren't available yet; they'll come later. SKR.site stays read-only: we never sign for you.",
  },
  {
    kicker: "4 of 4",
    title: "If something looks off",
    body: "Here is what you may see. Unclaimed: the name has no owner yet. Invalid: the name has letters, numbers and hyphens only, up to 63 characters. No picture: you see the SKR raven and a short tip. Lookup busy or down: you get a retry button, never a raw error. No 3D: if your device can't draw the 3D card, you get a flat card you can still flip.",
  },
] as const;

function shouldAutoOpen() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get("tutorial") === "1") return true;
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) !== "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, "1");
  } catch {
    // Private mode can block storage; the ? button still works.
  }
}

export default function PassportTutorial() {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  // Open after mount so the first-visit flag and ?tutorial=1 can be read on the client.
  useEffect(() => {
    const id = window.setTimeout(() => setOpen(shouldAutoOpen()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const close = useCallback(() => {
    markSeen();
    setOpen(false);
    setStep(0);
    openerRef.current?.focus();
  }, []);

  const start = useCallback(() => {
    setStep(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const root = dialogRef.current;
    const previous = document.activeElement as HTMLElement | null;
    root?.querySelector<HTMLElement>("button, [href]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !root) return;
      const focusable = [...root.querySelectorAll<HTMLElement>("button, [href]")].filter((el) => !el.hasAttribute("disabled"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [open, close, step]);

  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        className="pp-help"
        aria-label="How this works"
        aria-expanded={open}
        onClick={start}
      >
        ?
      </button>
      {open ? (
        <div className="pp-tut-scrim" onClick={close}>
          <div
            ref={dialogRef}
            className="pp-tut"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="pp-kicker">{current.kicker}</p>
            <h2 id={titleId} className="pp-tut-title display">{current.title}</h2>
            <p className="pp-tut-body">{current.body}</p>
            {step === 2 ? (
              <p className="pp-tut-body">
                Official AllDomains site:{" "}
                <a href={ALLDOMAINS_URL} target="_blank" rel="noopener noreferrer">alldomains.id</a>
              </p>
            ) : null}
            <div className="pp-tut-dots" aria-hidden="true">
              {STEPS.map((s, i) => (
                <span key={s.title} className={i === step ? "on" : undefined} />
              ))}
            </div>
            <div className="pp-tut-actions">
              <button type="button" className="chip pp-tut-skip" onClick={close}>Skip</button>
              <div className="pp-tut-nav">
                {step > 0 ? (
                  <button type="button" className="chip" onClick={() => setStep((n) => n - 1)}>Back</button>
                ) : null}
                {last ? (
                  <button type="button" className="btn pp-tut-next" onClick={close}>Got it</button>
                ) : (
                  <button type="button" className="btn pp-tut-next" onClick={() => setStep((n) => n + 1)}>Next</button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
