"use client";

// Edit your own Passport on SKR.site: picture and social records for a .skr name you own.
// Browsing stays read-only. A wallet is only asked for after you choose "Edit this Passport".
// Flow: connect -> owner check -> fill in -> server builds and dry-runs an unsigned transaction ->
// this page re-checks it with the same allowlist guard -> plain summary with deposit and fee -> your wallet signs.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Wallet } from "@wallet-standard/base";
import { EDITABLE_RECORDS, RECORD_LABEL, type EditableRecord } from "@/app/lib/passportEdit/records";
import { diffChanges, fieldError, labelOf, sol, walletMessage, type PrepareResult, type RecordValues } from "@/app/lib/passportEdit/client";
import type { EditWallet } from "@/app/lib/editWallet";

export type PictureStatus = "ok" | "missing" | "unsupported" | "broken";

export function PictureTip({ status }: { status?: PictureStatus }) {
  if (!status || status === "ok") return null;
  return <p className="banner pp-pic-tip">{pictureTipText(status)}</p>;
}

export function pictureTipText(status: PictureStatus): string {
  return status === "unsupported"
    ? "This picture link isn't supported, so you're seeing the SKR raven. Use a public https://, ipfs:// or ar:// image. If you own this name, edit your picture below."
    : status === "broken"
      ? "The picture couldn't be loaded, so you're seeing the SKR raven. If you own this name, edit your picture below."
      : "No picture is set, so you're seeing the SKR raven. If you own this name, add one below with Edit this Passport.";
}

const HINT: Record<EditableRecord, string> = {
  Pic: "https://… image, or ipfs:// / ar://",
  Twitter: "username, without @",
  Github: "username",
  Telegram: "username",
  Discord: "username",
  Email: "you@example.com",
  Url: "https://linktr.ee/you (profile links only)",
};

type Stage =
  | { k: "idle" }
  | { k: "pick"; wallets: Wallet[] }
  | { k: "form" }
  | { k: "review"; p: PrepareResult }
  | { k: "signing"; p: PrepareResult }
  | { k: "sent"; sig: string }
  | { k: "done"; sig: string }
  | { k: "failed"; sig?: string; msg: string };

const short = (a: string) => (a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

export function WalletPicker({ wallets, busy, onPick }: { wallets: Pick<Wallet, "name" | "icon">[]; busy?: boolean; onPick: (i: number) => void }) {
  if (!wallets.length) {
    return (
      <p className="note pp-edit-nowallet">
        No Solana wallet found in this browser. On a Seeker, open skr.site in Chrome and choose Seed Vault. On a computer, install a Solana wallet extension that supports the Solana Wallet Standard, then reload.
      </p>
    );
  }
  return (
    <div className="pp-edit-wallets" role="group" aria-label="Choose a wallet">
      {wallets.map((w, i) => (
        <button key={w.name} type="button" className="chip pp-edit-wallet" disabled={busy} onClick={() => onPick(i)}>
          {/* Wallet icons are data: URIs supplied by the wallet itself; next/image can't optimize them. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {w.icon ? <img src={w.icon} alt="" width={18} height={18} /> : null}
          <span>{/mobile wallet adapter/i.test(w.name) ? "Seed Vault (Mobile Wallet Adapter)" : w.name}</span>
        </button>
      ))}
    </div>
  );
}

export function ReviewSummary({ p, name }: { p: PrepareResult; name: string }) {
  return (
    <>
      <div className="pp-edit-review">
        <p className="pp-tx-label mono">TRANSACTION</p>
        <h3>Passport edit</h3>
        <ul className="pp-edit-writes">
          {p.writes.map((w) => (
            <li key={w.record}>
              <b>{w.label}{w.create ? " · new record" : ""}</b>
              {w.from ? <span className="mono muted">from: {w.from}</span> : null}
              <span className={`mono ${w.to ? "to" : "cleared"}`}>{w.to ? `to: ${w.to}` : "cleared"}</span>
            </li>
          ))}
        </ul>
        <dl className="pp-edit-cost">
          <dt>Record deposit</dt>
          <dd className="mono">{sol(p.rentLamports)} SOL</dd>
          <dt>Network fee</dt>
          <dd className="mono">{sol(p.feeLamports)} SOL</dd>
          <dt><b>Total</b></dt>
          <dd className="mono"><b>{sol(p.totalLamports)} SOL</b></dd>
        </dl>
        <p className="note">
          Small fee: Solana keeps a small deposit, called rent, in the record&apos;s own account so the record can stay on the chain. It is not paid to SKR.site or to anyone else. The network fee is the small cost of writing it. Your wallet has {sol(p.walletLamports, 6)} SOL.
        </p>
      </div>
      <ul className="pp-edit-checks">
        <li>✓ Only the records listed above change for {name}.</li>
        <li>✓ Nothing is sent to anyone. Apart from the deposit and network fee above, no SOL or tokens leave your wallet. This page checked every instruction: only AllDomains record updates for your own name and a compute budget.</li>
        <li>✓ It passed a dry run on Solana mainnet just now.</li>
        <li>✓ Your wallet signs. SKR.site never sees your keys and never signs for you.</li>
      </ul>
    </>
  );
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || (r.status === 429 ? "Solana is busy right now. Wait a few seconds and try again." : "SKR.site couldn't prepare that just now. Try again in a moment."));
  return j as T;
}

export default function EditPassport({ domain }: { domain?: string }) {
  const [name, setName] = useState<string | undefined>(domain);
  const [stage, setStage] = useState<Stage>({ k: "idle" });
  const [wallet, setWallet] = useState<EditWallet | null>(null);
  const [current, setCurrent] = useState<RecordValues>({});
  const [values, setValues] = useState<RecordValues>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const walletRef = useRef<EditWallet | null>(null);
  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  // On /passport the name comes from the search box.
  useEffect(() => {
    if (domain) return;
    const on = (e: Event) => {
      const n = (e as CustomEvent<{ name?: string | null }>).detail?.name || undefined;
      setName(n);
      setStage({ k: "idle" });
      setErr(null);
    };
    document.addEventListener("pp:wallet", on);
    return () => document.removeEventListener("pp:wallet", on);
  }, [domain]);

  useEffect(() => () => void walletRef.current?.disconnect(), []);

  const label = name ? labelOf(name) : "";
  const display = label ? `${label}.skr` : "";

  const start = useCallback(async () => {
    setErr(null);
    const m = await import("@/app/lib/editWallet");
    m.registerMobileWallet();
    const refresh = () => setStage((s) => (s.k === "pick" ? { k: "pick", wallets: m.editWallets() } : s));
    setStage({ k: "pick", wallets: m.editWallets() });
    // Wallet extensions can register a moment after the page loads.
    const off = m.onWalletsChange(refresh);
    window.setTimeout(off, 15_000);
  }, []);

  const pick = useCallback(
    async (i: number) => {
      if (stage.k !== "pick") return;
      setErr(null);
      setBusy(true);
      try {
        const m = await import("@/app/lib/editWallet");
        const w = await m.connectEditWallet(stage.wallets[i]);
        // Fresh owner read. A busy RPC can return no owner, so retry before saying anything.
        let v: { status?: string; owner?: string; wrapped?: boolean; records?: Record<string, unknown>; error?: string } = {};
        for (let i = 0; i < 3; i++) {
          const r = await fetch(`/api/passport/view?name=${encodeURIComponent(display)}&t=${Date.now()}`, { cache: "no-store" });
          v = await r.json().catch(() => ({}));
          if (r.ok && (v.owner || v.status === "empty" || v.status === "invalid")) break;
          await new Promise((res) => setTimeout(res, 1200));
        }
        if (v.wrapped) throw new Error(`${display} is wrapped as an NFT, so SKR.site can't edit its records.`);
        if (!v.owner && v.status === "empty") throw new Error(`${display} isn't claimed, so there's nothing to edit.`);
        if (!v.owner) throw new Error(`Couldn't read who owns ${display} from Solana just now. Try again in a moment.`);
        if (v.owner !== w.address) {
          await w.disconnect();
          throw new Error(`The connected wallet (${short(w.address)}) doesn't own ${display}. Only the wallet that holds the name can edit it.`);
        }
        const recs: RecordValues = {};
        for (const k of EDITABLE_RECORDS) if (typeof v.records?.[k] === "string") recs[k] = v.records[k];
        setWallet(w);
        setCurrent(recs);
        setValues({ ...recs });
        setStage({ k: "form" });
      } catch (e) {
        setErr(/doesn't own|wrapped|isn't claimed|couldn't read/i.test(String((e as Error)?.message)) ? (e as Error).message : walletMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [stage, display],
  );

  const changes = diffChanges(current, values);
  const invalid = EDITABLE_RECORDS.some((r) => fieldError(r, current, values));

  const review = async () => {
    if (!wallet) return;
    setErr(null);
    setBusy(true);
    try {
      const p = await postJson<PrepareResult>("/api/passport/edit/prepare", { name: display, wallet: wallet.address, changes });
      const { checkPrepared } = await import("@/app/lib/passportEdit/client");
      checkPrepared(p, wallet.address, display);
      setStage({ k: "review", p });
    } catch (e) {
      const m = (e as Error)?.message || "";
      setErr((e as Error)?.name === "GuardError" ? `Refused by the safety check: ${m}. Nothing was signed.` : m);
    } finally {
      setBusy(false);
    }
  };

  const sign = async (p: PrepareResult) => {
    if (!wallet) return;
    setErr(null);
    setStage({ k: "signing", p });
    try {
      // Re-check right before signing, on the exact bytes the wallet will see.
      const { checkPrepared } = await import("@/app/lib/passportEdit/client");
      const tx = checkPrepared(p, wallet.address, display);
      const sig = await wallet.signAndSend(tx.serialize(), async (signed) => {
        const out = await postJson<{ signature: string }>("/api/passport/edit/send", { name: display, wallet: wallet.address, transaction: signed });
        return out.signature;
      }, p.contextSlot);
      setStage({ k: "sent", sig });
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        try {
          const s = await (await fetch(`/api/passport/edit/status?sig=${encodeURIComponent(sig)}`, { cache: "no-store" })).json();
          if (s.failed) return setStage({ k: "failed", sig, msg: "Solana rejected the transaction. Your records did not change (only the network fee may have been charged)." });
          if (s.confirmed) return setStage({ k: "done", sig });
        } catch {
          // keep polling
        }
      }
      setStage({ k: "failed", sig, msg: "We couldn't confirm it yet. Check it on Solscan; if it went through, your Passport will show the change shortly." });
    } catch (e) {
      setStage({ k: "review", p });
      setErr((e as Error)?.name === "GuardError" || (e as Error)?.name === "EditCheckError" ? (e as Error).message : walletMessage(e));
    }
  };

  return (
    <section className="panel settings pp-manage pp-edit" aria-labelledby="pp-edit-title">
      <h2 className="pp-manage-title" id="pp-edit-title">Edit this Passport</h2>

      {stage.k === "idle" ? (
        <>
          <p>
            If you own {display ? <b id="pp-manage-name">{display}</b> : "a .skr name"}, you can change its picture and social links right here. Browsing stays read-only; your wallet is only asked when you choose to edit, and it signs only the Passport record updates you approve. It never moves funds.
          </p>
          {display ? (
            <button type="button" className="btn pp-edit-start" onClick={start}>Edit this Passport</button>
          ) : (
            <p className="note">Look up a .skr name above, then choose Edit this Passport.</p>
          )}
        </>
      ) : null}

      {stage.k === "pick" ? (
        <>
          <p>Connect the wallet that owns <b>{display}</b>. On a Seeker, choose Seed Vault. SKR.site only reads your public address to check that it owns the name.</p>
          <WalletPicker wallets={stage.wallets} busy={busy} onPick={pick} />
          {busy ? <p className="note"><span className="spin" /> Waiting for your wallet…</p> : null}
          <button type="button" className="chip pp-edit-cancel" disabled={busy} onClick={() => { setErr(null); setStage({ k: "idle" }); }}>Cancel</button>
        </>
      ) : null}

      {stage.k === "form" && wallet ? (
        <form className="pp-edit-form" onSubmit={(e) => { e.preventDefault(); if (changes.length && !invalid && !busy) review(); }}>
          <p className="note">Owner {short(wallet.address)} · connected with {wallet.name}</p>
          {EDITABLE_RECORDS.map((r) => {
            const fe = fieldError(r, current, values);
            return (
              <label key={r} className="pp-edit-field">
                <span>{RECORD_LABEL[r]}</span>
                <input
                  className={`mono${fe ? " bad" : ""}`}
                  value={values[r] ?? ""}
                  onChange={(e) => setValues((s) => ({ ...s, [r]: e.target.value }))}
                  placeholder={HINT[r]}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode={r === "Email" ? "email" : r === "Pic" || r === "Url" ? "url" : "text"}
                />
                {fe ? <em className="pp-edit-err">{fe}</em> : null}
              </label>
            );
          })}
          <p className="note">Leave a field empty to clear that record. A new record needs a small SOL deposit that stays in the record account on Solana; you&apos;ll see the exact amount before you approve.</p>
          <div className="pp-edit-actions">
            <button type="submit" className="btn" disabled={!changes.length || invalid || busy}>
              {busy ? "Checking…" : changes.length ? `Review ${changes.length} change${changes.length === 1 ? "" : "s"}` : "No changes yet"}
            </button>
            <button type="button" className="chip" disabled={busy} onClick={() => { void wallet.disconnect(); setWallet(null); setErr(null); setStage({ k: "idle" }); }}>Disconnect</button>
          </div>
        </form>
      ) : null}

      {(stage.k === "review" || stage.k === "signing") ? (
        <>
          <ReviewSummary p={stage.p} name={display} />
          <div className="pp-edit-actions">
            <button type="button" className="btn" disabled={stage.k === "signing"} onClick={() => sign(stage.p)}>
              {stage.k === "signing" ? "Waiting for your wallet…" : "Approve in wallet"}
            </button>
            <button type="button" className="chip" disabled={stage.k === "signing"} onClick={() => { setErr(null); setStage({ k: "form" }); }}>Back</button>
          </div>
        </>
      ) : null}

      {stage.k === "sent" ? (
        <p><span className="spin" /> Sent. Waiting for Solana to confirm… <a href={`https://solscan.io/tx/${stage.sig}`} target="_blank" rel="noopener noreferrer">View on Solscan</a></p>
      ) : null}

      {stage.k === "done" ? (
        <>
          <p>Done. Your Passport records are updated on Solana. <a href={`https://solscan.io/tx/${stage.sig}`} target="_blank" rel="noopener noreferrer">View on Solscan</a></p>
          <button type="button" className="btn" onClick={() => window.location.reload()}>Refresh Passport</button>
        </>
      ) : null}

      {stage.k === "failed" ? (
        <>
          <p>{stage.msg} {stage.sig ? <a href={`https://solscan.io/tx/${stage.sig}`} target="_blank" rel="noopener noreferrer">View on Solscan</a> : null}</p>
          <button type="button" className="chip" onClick={() => setStage({ k: "form" })}>Back</button>
        </>
      ) : null}

      {err ? <p className="banner pp-edit-msg" role="alert">{err}</p> : null}
      <p className="note">Color and badge choices aren&apos;t saved yet. The color dots only preview the card on this device.</p>
    </section>
  );
}
