"use client";
// Website side of Host a meetup: reads from skr.site's meetup API and runs the sign flow.
// Every transaction is re-checked here with the meetup guard before the wallet is asked to sign.
import { Buffer } from "buffer";
import { VersionedTransaction } from "@solana/web3.js";
import { guardMeetupTx } from "./guard";
import type { RecordKind, EventRecord } from "./schema";
import type { MeetupWallet } from "./wallet";

export interface MeetupConfig {
  enabled: boolean;
  cluster?: "devnet";
  issuer?: string;
  credential?: string;
  schemas?: Record<RecordKind, string>;
  takedown?: string;
  reason?: string;
}
export interface EventView extends EventRecord {
  address: string;
  solscan: string;
}
export interface EventDetails {
  event: EventView;
  hidden: boolean;
  registered: number;
  checkedIn: number;
  spotsLeft: number;
  host: { label: string; wallet: string; hosted: number; real: number };
  me: null | { entrant: number | null; registration: string | null; checkedIn: boolean; checkin: string | null; isHost: boolean };
  cluster: "devnet";
}
export interface Prepared {
  transaction: string;
  attestation: string;
  rentLamports: number;
  feeLamports: number;
  walletLamports: number;
  summary: string[];
  cluster: "devnet";
  entrant?: number;
  url?: string;
}
export interface Sent {
  signature: string;
  attestation: string;
  solscan: string;
  doorKey?: string;
  onlineCode?: string;
}
export interface Mine {
  hosting: EventView[];
  going: (EventView & { entrant: number; checkedIn: boolean })[];
  hostAs: string | null;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}) } });
  } catch {
    throw new Error("Couldn't reach skr.site. Check your connection.");
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (!res.ok) throw Object.assign(new Error(body?.error || "Something went wrong. Nothing was signed."), { status: res.status });
  return body as T;
}

const q = encodeURIComponent;
export const meetupsApi = {
  config: () => call<MeetupConfig>("/api/meetups/config"),
  event: (label: string, slug: string, wallet?: string) => call<EventDetails>(`/api/meetups/event?label=${q(label)}&slug=${q(slug)}${wallet ? `&wallet=${q(wallet)}` : ""}`),
  mine: (wallet: string) => call<Mine>(`/api/meetups/mine?wallet=${q(wallet)}`),
  prepare: (body: Record<string, unknown>) => call<Prepared>("/api/meetups/prepare", { method: "POST", body: JSON.stringify(body) }),
  send: (body: { kind: RecordKind; wallet: string; transaction: string }) => call<Sent>("/api/meetups/send", { method: "POST", body: JSON.stringify(body) }),
  door: (body: { wallet: string; message: string; signature: string }) => call<{ doorKey: string; onlineCode: string; event: string }>("/api/meetups/door", { method: "POST", body: JSON.stringify(body) }),
};

/** Guard, sign, send. Returns what the server sent back. */
export async function signAndSend(kind: RecordKind, prepared: Prepared, wallet: MeetupWallet, cfg: MeetupConfig): Promise<Sent> {
  if (!cfg.enabled || !cfg.issuer || !cfg.credential || !cfg.schemas) throw new Error("Meetups aren't switched on here.");
  const tx = VersionedTransaction.deserialize(Buffer.from(prepared.transaction, "base64"));
  const report = guardMeetupTx(tx, { kind, payer: wallet.address, issuer: cfg.issuer, credential: cfg.credential, schema: cfg.schemas[kind] });
  if (report.attestation !== prepared.attestation) throw new Error("The record address changed. Nothing was signed.");
  const signed = await wallet.signTransaction(tx.serialize());
  return meetupsApi.send({ kind, wallet: wallet.address, transaction: signed });
}

const DOOR_LS = "skr.meetups.door.v1";
export function savedDoor(event: string): { doorKey: string; onlineCode: string } | null {
  try {
    return (JSON.parse(localStorage.getItem(DOOR_LS) || "{}") as Record<string, { doorKey: string; onlineCode: string }>)[event] ?? null;
  } catch {
    return null;
  }
}
export function saveDoor(event: string, v: { doorKey: string; onlineCode: string }) {
  try {
    const all = JSON.parse(localStorage.getItem(DOOR_LS) || "{}");
    all[event] = v;
    localStorage.setItem(DOOR_LS, JSON.stringify(all));
  } catch {
    // Storage blocked: the host can open the door again by signing.
  }
}

/** The link people share and the QR carries: <name>.skr.site/<slug> on skr.site, the path form on previews. */
export function eventLink(label: string, slug: string): string {
  if (typeof window === "undefined") return `/m/${label}/${slug}`;
  const h = window.location.hostname;
  if (h === "skr.site" || h.endsWith(".skr.site")) return `https://${label}.skr.site/${slug}`;
  return `${window.location.origin}/m/${label}/${slug}`;
}

export function sol(lamports: number): string {
  return (lamports / 1e9).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

export function walletError(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? "");
  if (/reject|declin|cancel|denied/i.test(m)) return "You declined in your wallet. Nothing was signed.";
  if (m && m.length < 200) return m;
  return "The wallet couldn't finish. Nothing was signed.";
}
