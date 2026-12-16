// End-to-end devnet test for Host a meetup with two throwaway wallets (host + guest).
// Talks to a running SKR.site (BASE) exactly like the app does: prepare → guard → wallet signs → send.
// Usage: BASE=http://localhost:3077 HOST_KEYPAIR=… GUEST_KEYPAIR=… HOST_LABEL=meetuptest npx vite-node --config vitest.config.ts scripts/meetups-devnet-e2e.ts
// Prints signatures and Solscan devnet links only (never keys).
import fs from "node:fs";
import { Buffer } from "buffer";
import { Keypair, VersionedTransaction } from "@solana/web3.js";
import { guardMeetupTx } from "../app/lib/meetups/guard";
import { currentWindow, qrCode } from "../app/lib/meetups/codes";
import type { RecordKind } from "../app/lib/meetups/schema";

const BASE = process.env.BASE || "http://localhost:3077";
const load = (p: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
const host = load(process.env.HOST_KEYPAIR!);
const guest = load(process.env.GUEST_KEYPAIR!);
const label = process.env.HOST_LABEL || "meetuptest";
const slug = process.env.SLUG || `e2e-${Date.now().toString(36)}`;
const out: Record<string, unknown> = { label, slug };

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await res.json();
  if (!res.ok) throw new Error(`${path} ${res.status}: ${j.error}`);
  return j as T;
}
type Cfg = { issuer: string; credential: string; schemas: Record<RecordKind, string> };
type Prepared = { transaction: string; attestation: string; rentLamports: number; feeLamports: number };
type Sent = { signature: string; attestation: string; solscan: string; doorKey?: string; onlineCode?: string };

async function signSend(kind: RecordKind, prepared: Prepared, kp: Keypair, cfg: Cfg): Promise<Sent> {
  const tx = VersionedTransaction.deserialize(Buffer.from(prepared.transaction, "base64"));
  const rep = guardMeetupTx(tx, { kind, payer: kp.publicKey.toBase58(), issuer: cfg.issuer, credential: cfg.credential, schema: cfg.schemas[kind] });
  if (rep.attestation !== prepared.attestation) throw new Error("attestation mismatch");
  tx.sign([kp]);
  return call<Sent>("/api/meetups/send", { kind, wallet: kp.publicKey.toBase58(), transaction: Buffer.from(tx.serialize()).toString("base64") });
}

const cfg = await call<Cfg>("/api/meetups/config");
const now = Math.floor(Date.now() / 1000);
const draft = { title: "SKR.site devnet e2e meetup", slug, starts: now + 600, ends: now + 600 + 7200, cap: 5, online: false, place: "Public library, Denver", about: "Automated devnet test of Host a meetup.", links: ["https://www.skr.site"], flyer: "" };

const pe = await call<Prepared>("/api/meetups/prepare", { kind: "event", label, wallet: host.publicKey.toBase58(), draft });
out.eventRentSol = (pe.rentLamports + pe.feeLamports) / 1e9;
const se = await signSend("event", pe, host, cfg);
out.event = { signature: se.signature, record: se.attestation, solscan: se.solscan };
const doorKey = se.doorKey!;

const pr = await call<Prepared>("/api/meetups/prepare", { kind: "registration", label, slug, wallet: guest.publicKey.toBase58() });
out.registerRentSol = (pr.rentLamports + pr.feeLamports) / 1e9;
const sr = await signSend("registration", pr, guest, cfg);
out.register = { signature: sr.signature, record: sr.attestation, solscan: sr.solscan };

const pending = await call<{ stamps: { title: string; pending?: boolean }[] }>(`/api/passport/stamps?wallet=${guest.publicKey.toBase58()}`);
out.pendingVisaShown = pending.stamps.some((s) => s.title === draft.title && s.pending);

// Wrong code is refused before anything is signed.
try {
  await call("/api/meetups/prepare", { kind: "checkin", label, slug, wallet: guest.publicKey.toBase58(), code: "ZZZZZZZZ" });
  out.wrongCodeRefused = false;
} catch {
  out.wrongCodeRefused = true;
}
const code = qrCode(doorKey, currentWindow());
const pc = await call<Prepared>("/api/meetups/prepare", { kind: "checkin", label, slug, wallet: guest.publicKey.toBase58(), code });
out.checkinRentSol = (pc.rentLamports + pc.feeLamports) / 1e9;
const sc = await signSend("checkin", pc, guest, cfg);
out.checkin = { signature: sc.signature, record: sc.attestation, solscan: sc.solscan };

await new Promise((r) => setTimeout(r, 2500));
const stamps = await call<{ stamps: { title: string; pending?: boolean; host?: string; network?: string }[] }>(`/api/passport/stamps?wallet=${guest.publicKey.toBase58()}`);
out.inkedStamp = stamps.stamps.find((s) => s.title === draft.title && !s.pending) ?? null;
const details = await call<{ registered: number; checkedIn: number; spotsLeft: number }>(`/api/meetups/event?label=${label}&slug=${slug}`);
out.counts = details;
if (process.env.DOOR_OUT) fs.writeFileSync(process.env.DOOR_OUT, JSON.stringify({ event: se.attestation, doorKey, onlineCode: se.onlineCode }), { mode: 0o600 });
console.log(JSON.stringify(out, null, 2));
