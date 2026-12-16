// Server-only: Host a meetup on the Solana Attestation Service. Round 1 runs on DEVNET only, behind MEETUPS_CLUSTER=devnet.
// Secrets (issuer key, door secret, Helius key) stay in server env vars and are never returned or logged.
//
// Env:
//   MEETUPS_CLUSTER=devnet                  turns meetups on (anything else: off)
//   MEETUPS_ISSUER_SECRET=[..64 numbers..]   devnet issuer keypair; an authorized signer of the credential, holds no SOL
//   MEETUPS_CREDENTIAL_AUTHORITY=<pubkey>   the credential's authority (public); the credential address comes from it
//   MEETUPS_DOOR_SECRET=<64 hex>            derives each event's door key
//   MEETUPS_RPC_URL=<url>                    optional devnet RPC; else Helius devnet (HELIUS_API_KEY), else public devnet
//   MEETUPS_TEST_HOSTS=label:wallet,...     devnet only: lets a test wallet host as a name it doesn't own
//   MEETUPS_HIDDEN=label/slug,...           our hide switch (also HIDDEN_EVENTS below)
import { Buffer } from "buffer";
import { verify as edVerify } from "node:crypto";
import bs58 from "bs58";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { resolveSkrDomain, reverseResolveWallet } from "../resolver";
import { forgetTtl, ttlCached } from "../ttlCache";
import type { Stamp } from "../stampRegistry";
import { doorKeyFor, onlineCode, verifyCode } from "./codes";
import { MeetupGuardError, doorMessage, guardMeetupSimulationLogs, guardMeetupTx, parseDoorMessage } from "./guard";
import { checkInOpen, draftProblems, normalizeDraft, type EventDraft } from "./rules";
import {
  ATTESTATION_ACCOUNT,
  OFFSET,
  SAS_PROGRAM,
  attestationPda,
  checkinNonce,
  createAttestationData,
  credentialPda,
  decodeCheckin,
  decodeEvent,
  decodeRegistration,
  encodeCheckin,
  encodeEvent,
  encodeRegistration,
  eventFingerprint,
  eventNonce,
  parseAttestation,
  registrationNonce,
  schemaPda,
  solscan,
  type CheckinRecord,
  type EventRecord,
  type RecordKind,
  type RegistrationRecord,
} from "./schema";

export class MeetupError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Events we hid after a report. Add "label/slug" here or in MEETUPS_HIDDEN. */
export const HIDDEN_EVENTS: string[] = [];
export const TAKEDOWN_EMAIL = "support@skr.site";

export type Cluster = "devnet";
export function meetupsCluster(): Cluster | null {
  return (process.env.MEETUPS_CLUSTER || "").trim() === "devnet" ? "devnet" : null;
}

interface Setup {
  cluster: Cluster;
  issuer: Keypair;
  credential: PublicKey;
  schemas: Record<RecordKind, PublicKey>;
  doorSecret: string;
}
let cached: Setup | null = null;
export function setup(): Setup {
  const cluster = meetupsCluster();
  if (!cluster) throw new MeetupError("Meetups aren't switched on here.", 404);
  if (cached) return cached;
  let issuer: Keypair;
  try {
    issuer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.MEETUPS_ISSUER_SECRET || "")));
  } catch {
    throw new MeetupError("Meetups aren't set up on this server yet.", 503);
  }
  const authority = (process.env.MEETUPS_CREDENTIAL_AUTHORITY || "").trim();
  const doorSecret = (process.env.MEETUPS_DOOR_SECRET || "").trim();
  if (!authority || !/^[0-9a-f]{64}$/i.test(doorSecret)) throw new MeetupError("Meetups aren't set up on this server yet.", 503);
  const credential = credentialPda(new PublicKey(authority));
  cached = {
    cluster,
    issuer,
    credential,
    schemas: { event: schemaPda(credential, "event"), registration: schemaPda(credential, "registration"), checkin: schemaPda(credential, "checkin") },
    doorSecret,
  };
  return cached;
}

export function publicConfig() {
  const cluster = meetupsCluster();
  if (!cluster) return { enabled: false as const };
  try {
    const s = setup();
    return {
      enabled: true as const,
      cluster: s.cluster,
      program: SAS_PROGRAM.toBase58(),
      issuer: s.issuer.publicKey.toBase58(),
      credential: s.credential.toBase58(),
      schemas: { event: s.schemas.event.toBase58(), registration: s.schemas.registration.toBase58(), checkin: s.schemas.checkin.toBase58() },
      takedown: TAKEDOWN_EMAIL,
    };
  } catch {
    return { enabled: false as const, cluster, reason: "not-configured" };
  }
}

function rpcUrls(): string[] {
  const urls: string[] = [];
  const custom = (process.env.MEETUPS_RPC_URL || "").trim();
  if (custom) urls.push(custom);
  const key = (process.env.HELIUS_API_KEY || "").trim();
  if (key) urls.push(`https://devnet.helius-rpc.com/?api-key=${key}`);
  urls.push("https://api.devnet.solana.com");
  return urls;
}
function scrub(msg: string): string {
  const key = (process.env.HELIUS_API_KEY || "").trim();
  let out = msg;
  if (key) out = out.split(key).join("***");
  return out.replace(/api-key=[^&\s"']+/gi, "api-key=***");
}
async function rpc<T>(op: (c: Connection) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const url of rpcUrls()) {
    try {
      return await op(new Connection(url, "confirmed"));
    } catch (e) {
      if (e instanceof MeetupError || e instanceof MeetupGuardError) throw e;
      last = e;
    }
  }
  throw new MeetupError(scrub(`Devnet is busy right now. Try again in a moment. (${String((last as Error)?.message ?? last).slice(0, 120)})`), 502);
}

// ---------- reading records ----------

export interface EventView extends EventRecord {
  address: string;
  solscan: string;
}

function readAccount(kind: RecordKind, address: string, data: Buffer): { record: EventRecord | RegistrationRecord | CheckinRecord; address: string } | null {
  const s = setup();
  try {
    const a = parseAttestation(data);
    if (a.credential !== s.credential.toBase58() || a.schema !== s.schemas[kind].toBase58()) return null;
    const record = kind === "event" ? decodeEvent(a.data) : kind === "registration" ? decodeRegistration(a.data) : decodeCheckin(a.data);
    return { record, address };
  } catch {
    return null;
  }
}

async function scan(kind: RecordKind, filters: { offset: number; bytes: string }[]) {
  const s = setup();
  return rpc(async (c) => {
    const res = await c.getProgramAccounts(SAS_PROGRAM, {
      commitment: "confirmed",
      filters: [{ memcmp: { offset: 0, bytes: bs58.encode([ATTESTATION_ACCOUNT]) } }, { memcmp: { offset: OFFSET.schema, bytes: s.schemas[kind].toBase58() } }, ...filters.map((f) => ({ memcmp: f }))],
    });
    return res.map((r) => readAccount(kind, r.pubkey.toBase58(), Buffer.from(r.account.data))).filter((x): x is NonNullable<typeof x> => Boolean(x));
  });
}

export function eventAddress(label: string, slug: string): PublicKey {
  const s = setup();
  return attestationPda(s.credential, s.schemas.event, eventNonce(label, slug));
}

export function isHidden(label: string, slug: string): boolean {
  const list = [...HIDDEN_EVENTS, ...(process.env.MEETUPS_HIDDEN || "").split(",")].map((x) => x.trim().toLowerCase()).filter(Boolean);
  return list.includes(`${label}/${slug}`);
}

function toView(rec: EventRecord, address: string): EventView {
  return { ...rec, address, solscan: solscan("account", address, setup().cluster) };
}

export async function getEvent(label: string, slug: string, fresh = false): Promise<EventView | null> {
  const address = eventAddress(label, slug);
  const load = () =>
    rpc(async (c) => {
      const info = await c.getAccountInfo(address, "confirmed");
      if (!info || !info.owner.equals(SAS_PROGRAM)) return null;
      const r = readAccount("event", address.toBase58(), Buffer.from(info.data));
      if (!r) return null;
      const rec = r.record as EventRecord;
      if (rec.label !== label || rec.slug !== slug) return null;
      return toView(rec, address.toBase58());
    });
  return fresh ? load() : ttlCached(`meetup:event:${address.toBase58()}`, 15_000, load);
}

export async function registrationsFor(event: string) {
  return scan("registration", [{ offset: OFFSET.event, bytes: event }]).then((r) => r.map((x) => ({ ...(x.record as RegistrationRecord), address: x.address })));
}
export async function checkinsFor(event: string) {
  return scan("checkin", [{ offset: OFFSET.event, bytes: event }]).then((r) => r.map((x) => ({ ...(x.record as CheckinRecord), address: x.address })));
}
export async function eventsByHost(host: string) {
  return scan("event", [{ offset: OFFSET.subject, bytes: host }]).then((r) => r.map((x) => toView(x.record as EventRecord, x.address)));
}
async function registrationsByGuest(guest: string) {
  return scan("registration", [{ offset: OFFSET.subject, bytes: guest }]).then((r) => r.map((x) => ({ ...(x.record as RegistrationRecord), address: x.address })));
}
async function checkinsByGuest(guest: string) {
  return scan("checkin", [{ offset: OFFSET.subject, bytes: guest }]).then((r) => r.map((x) => ({ ...(x.record as CheckinRecord), address: x.address })));
}
async function eventsByAddress(addresses: string[]): Promise<Map<string, EventView>> {
  const out = new Map<string, EventView>();
  const uniq = [...new Set(addresses)].slice(0, 100);
  if (!uniq.length) return out;
  await rpc(async (c) => {
    const infos = await c.getMultipleAccountsInfo(uniq.map((a) => new PublicKey(a)), "confirmed");
    infos.forEach((info, i) => {
      if (!info) return;
      const r = readAccount("event", uniq[i], Buffer.from(info.data));
      if (r) out.set(uniq[i], toView(r.record as EventRecord, uniq[i]));
    });
  });
  return out;
}

/** How many events a host has run, and how many had at least 2 guests check in ("real" events). */
export async function hostStats(host: string): Promise<{ hosted: number; real: number }> {
  return ttlCached(`meetup:host:${host}`, 60_000, async () => {
    const events = await eventsByHost(host);
    const now = Date.now() / 1000;
    let real = 0;
    for (const e of events.filter((e) => e.starts < now).slice(0, 10)) {
      const c = await checkinsFor(e.address);
      if (c.length >= 2) real++;
    }
    return { hosted: events.length, real };
  });
}

export async function eventDetails(label: string, slug: string, viewer?: string) {
  const event = await getEvent(label, slug);
  if (!event) return null;
  const hidden = isHidden(label, slug);
  const [regs, checks, stats] = await Promise.all([registrationsFor(event.address), checkinsFor(event.address), hostStats(event.host)]);
  const mine = viewer ? regs.find((r) => r.guest === viewer) : undefined;
  const myCheck = viewer ? checks.find((c) => c.guest === viewer) : undefined;
  return {
    event: hidden ? { ...event, about: "", links: [], flyer: "", place: event.online ? "" : event.place } : event,
    hidden,
    registered: regs.length,
    checkedIn: checks.length,
    spotsLeft: Math.max(0, event.cap - regs.length),
    host: { label: event.label, wallet: event.host, ...stats },
    me: viewer ? { entrant: mine?.entrant ?? null, registration: mine?.address ?? null, checkedIn: Boolean(myCheck), checkin: myCheck?.address ?? null, isHost: viewer === event.host } : null,
    cluster: setup().cluster,
  };
}

/** A wallet's meetups: the events it hosts and the ones it registered for. */
export async function myMeetups(wallet: string) {
  const [hosting, regs, checks] = await Promise.all([eventsByHost(wallet), registrationsByGuest(wallet), checkinsByGuest(wallet)]);
  const events = await eventsByAddress(regs.map((r) => r.event));
  const going = regs
    .map((r) => {
      const e = events.get(r.event);
      if (!e) return null;
      return { ...e, entrant: r.entrant, checkedIn: checks.some((c) => c.event === r.event) };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x) && !isHidden(x!.label, x!.slug));
  return { hosting: hosting.sort((a, b) => b.starts - a.starts), going: going.sort((a, b) => b.starts - a.starts) };
}

/** Community stamps for a Passport: inked for each check-in, pending (outlined) for each registration without one. */
export async function communityStamps(wallet: string): Promise<Stamp[]> {
  if (!meetupsCluster()) return [];
  try {
    setup();
  } catch {
    return [];
  }
  return ttlCached(`meetup:stamps:${wallet}`, 20_000, async () => {
    const [regs, checks] = await Promise.all([registrationsByGuest(wallet), checkinsByGuest(wallet)]);
    const events = await eventsByAddress([...regs.map((r) => r.event), ...checks.map((c) => c.event)]);
    const out: Stamp[] = [];
    const cluster = setup().cluster;
    for (const c of checks) {
      const e = events.get(c.event);
      if (!e || isHidden(e.label, e.slug)) continue;
      out.push(stampFor(e, cluster, false, c.address, c.at));
    }
    for (const r of regs) {
      if (checks.some((c) => c.event === r.event)) continue;
      const e = events.get(r.event);
      if (!e || isHidden(e.label, e.slug)) continue;
      out.push(stampFor(e, cluster, true, r.address, r.at, r.entrant));
    }
    return out;
  });
}

function stampWords(title: string): [string, string] {
  const words = title.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [words[0]?.slice(0, 10) ?? "Meetup", "Meetup"];
  return [words[0].slice(0, 10), words.slice(1).join(" ").slice(0, 10)];
}

export function stampFor(e: EventView, cluster: Cluster, pending: boolean, record: string, at: number, entrant?: number): Stamp {
  const year = new Date(e.starts * 1000).getUTCFullYear();
  return {
    id: `sas:${e.address}`,
    source: "community",
    eventId: e.address,
    stamp: stampWords(e.title),
    title: e.title,
    year,
    detail: pending ? `Registered as #${entrant}. Check in at the door to ink it.` : `Checked in at ${e.online ? "an online meetup" : e.place}.`,
    ink: "#bebebe",
    asset: record,
    solscan: solscan("account", record, cluster),
    host: `${e.label}.skr`,
    pending,
    network: cluster,
    url: `/m/${e.label}/${e.slug}`,
    at,
  };
}

// ---------- building and checking transactions ----------

export interface Prepared {
  transaction: string;
  attestation: string;
  rentLamports: number;
  feeLamports: number;
  walletLamports: number;
  summary: string[];
  cluster: Cluster;
  lastValidBlockHeight: number;
}

async function build(kind: RecordKind, payer: PublicKey, nonce: PublicKey, data: Buffer, summary: string[]): Promise<Prepared> {
  const s = setup();
  const attestation = attestationPda(s.credential, s.schemas[kind], nonce);
  const ix = new TransactionInstruction({
    programId: SAS_PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: s.issuer.publicKey, isSigner: true, isWritable: false },
      { pubkey: s.credential, isSigner: false, isWritable: false },
      { pubkey: s.schemas[kind], isSigner: false, isWritable: false },
      { pubkey: attestation, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: createAttestationData(nonce, data, 0),
  });
  return rpc(async (c) => {
    const existing = await c.getAccountInfo(attestation, "confirmed");
    if (existing) throw new MeetupError(kind === "event" ? "An event with that link already exists." : kind === "checkin" ? "You're already checked in." : "That spot was just taken. Try again.", 409);
    const size = 1 + 32 * 3 + 4 + data.length + 32 + 8 + 32;
    const [rent, latest, walletLamports] = await Promise.all([c.getMinimumBalanceForRentExemption(size), c.getLatestBlockhash("confirmed"), c.getBalance(payer, "confirmed")]);
    const msg = new TransactionMessage({
      payerKey: payer,
      recentBlockhash: latest.blockhash,
      instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 40_000 }), ix],
    }).compileToV0Message();
    const tx = new VersionedTransaction(msg);
    guardMeetupTx(tx, { kind, payer, issuer: s.issuer.publicKey, credential: s.credential, schema: s.schemas[kind] });
    const fee = 5000 * 2;
    if (walletLamports < rent + fee) throw new MeetupError(`Your wallet needs about ${((rent + fee) / 1e9).toFixed(4)} devnet SOL for this. Get free devnet SOL at faucet.solana.com.`, 402);
    const sim = await c.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: false, commitment: "confirmed", accounts: { encoding: "base64", addresses: [payer.toBase58()] } });
    if (sim.value.err) throw new MeetupError(`The dry run failed, so nothing was signed. ${simReason(sim.value.logs ?? [])}`, 409);
    guardMeetupSimulationLogs(sim.value.logs ?? []);
    const after = sim.value.accounts?.[0]?.lamports;
    if (typeof after === "number" && walletLamports - after > rent + fee) throw new MeetupError("The dry run moved more SOL than the record deposit and fee, so it was refused.", 409);
    tx.sign([s.issuer]);
    return {
      transaction: Buffer.from(tx.serialize()).toString("base64"),
      attestation: attestation.toBase58(),
      rentLamports: rent,
      feeLamports: fee,
      walletLamports,
      summary,
      cluster: s.cluster,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    };
  });
}

function simReason(logs: string[]): string {
  const l = logs.join("\n");
  if (/already in use/i.test(l)) return "That record already exists.";
  if (/insufficient/i.test(l)) return "Your wallet needs a little more devnet SOL.";
  return "Please try again.";
}

function pubkey(v: unknown, what = "wallet"): PublicKey {
  try {
    const k = new PublicKey(String(v ?? ""));
    if (!PublicKey.isOnCurve(k.toBytes())) throw new Error();
    return k;
  } catch {
    throw new MeetupError(`That isn't a valid ${what} address.`);
  }
}

function testHosts(): Map<string, string> {
  const m = new Map<string, string>();
  if (meetupsCluster() !== "devnet") return m;
  for (const pair of (process.env.MEETUPS_TEST_HOSTS || "").split(",")) {
    const [label, wallet] = pair.split(":").map((x) => x?.trim());
    if (label && wallet) m.set(label.toLowerCase(), wallet);
  }
  return m;
}

/** A host must own the .skr name (checked on mainnet, where names live). */
export async function checkHost(label: string, wallet: string): Promise<void> {
  if (testHosts().get(label) === wallet) return;
  const r = await resolveSkrDomain(label);
  if (r.status === "error") throw new MeetupError("We couldn't check that .skr name just now. Try again.", 502);
  if (!r.owner) throw new MeetupError(`${label}.skr isn't claimed.`, 403);
  if (r.owner !== wallet) throw new MeetupError(`Only the wallet that owns ${label}.skr can host as it.`, 403);
}

export async function hostLabelFor(wallet: string): Promise<string | null> {
  for (const [label, w] of testHosts()) if (w === wallet) return label;
  const r = await reverseResolveWallet(wallet).catch(() => null);
  return r?.domain ? r.domain.replace(/\.skr$/, "") : null;
}

const MAX_OPEN_EVENTS = 5;

export async function prepareEvent(input: { label: string; wallet: string; draft: EventDraft }): Promise<Prepared & { url: string }> {
  setup();
  const label = String(input.label ?? "").trim().toLowerCase().replace(/\.skr$/, "");
  if (!/^[a-z0-9-]{1,63}$/.test(label)) throw new MeetupError("That isn't a valid .skr name.");
  const host = pubkey(input.wallet);
  const draft = normalizeDraft({ ...input.draft, links: Array.isArray(input.draft?.links) ? input.draft.links.map(String) : [] } as EventDraft);
  const problems = draftProblems(draft);
  if (problems.length) throw new MeetupError(problems[0]);
  await checkHost(label, host.toBase58());
  const open = (await eventsByHost(host.toBase58())).filter((e) => e.ends > Date.now() / 1000);
  if (open.length >= MAX_OPEN_EVENTS) throw new MeetupError(`You can have up to ${MAX_OPEN_EVENTS} upcoming events at once.`, 429);
  const base = { label, slug: draft.slug, title: draft.title, starts: draft.starts, ends: draft.ends, cap: draft.cap, online: draft.online, place: draft.online ? "" : draft.place, about: draft.about, links: draft.links, flyer: draft.flyer };
  const record: EventRecord = { host: host.toBase58(), ...base, fingerprint: eventFingerprint(base) };
  const prepared = await build("event", host, eventNonce(label, draft.slug), encodeEvent(record), [
    `Publish "${record.title}" at ${label}.skr.site/${draft.slug}`,
    `${record.cap} spots, ${record.online ? "online" : record.place}`,
    "Your wallet pays the record's rent. SKR.site's issuer only approves it.",
  ]);
  return { ...prepared, url: `/m/${label}/${draft.slug}` };
}

// Entrant numbers handed out in the last minute, per event, so two guests registering together get different numbers.
const reserved = new Map<string, Map<number, number>>();
const locks = new Map<string, Promise<unknown>>();
function inOrder<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(key, next.catch(() => {}));
  return next;
}

/** The lowest free entrant number, or null when the event is full. Pure, for tests. */
export function nextEntrant(cap: number, taken: Iterable<number>, held: Iterable<number> = []): number | null {
  const used = new Set([...taken, ...held]);
  for (let n = 1; n <= cap; n++) if (!used.has(n)) return n;
  return null;
}

export async function prepareRegister(input: { label: string; slug: string; wallet: string }): Promise<Prepared & { entrant: number }> {
  const guest = pubkey(input.wallet);
  const event = await getEvent(input.label, input.slug, true);
  if (!event || isHidden(event.label, event.slug)) throw new MeetupError("That event wasn't found.", 404);
  if (event.ends < Date.now() / 1000) throw new MeetupError("This event has ended.", 410);
  return inOrder(event.address, async () => {
    const regs = await registrationsFor(event.address);
    if (regs.some((r) => r.guest === guest.toBase58())) throw new MeetupError("You're already registered.", 409);
    const now = Date.now();
    const held = reserved.get(event.address) ?? new Map<number, number>();
    for (const [n, until] of held) if (until < now) held.delete(n);
    const entrant = nextEntrant(event.cap, regs.map((r) => r.entrant), held.keys());
    if (entrant === null) throw new MeetupError(regs.length >= event.cap ? "This event is full." : "The last spots are being claimed right now. Try again in a minute.", 409);
    held.set(entrant, now + 60_000);
    reserved.set(event.address, held);
    const eventKey = new PublicKey(event.address);
    const prepared = await build("registration", guest, registrationNonce(eventKey, entrant), encodeRegistration({ guest: guest.toBase58(), event: event.address, entrant, at: Math.floor(now / 1000) }), [
      `Register for "${event.title}" as guest #${entrant}`,
      "Your wallet pays the record's rent. No entry fee, nothing else moves.",
    ]);
    return { ...prepared, entrant };
  });
}

export async function prepareCheckin(input: { label: string; slug: string; wallet: string; code: string }): Promise<Prepared> {
  const guest = pubkey(input.wallet);
  const event = await getEvent(input.label, input.slug, true);
  if (!event || isHidden(event.label, event.slug)) throw new MeetupError("That event wasn't found.", 404);
  if (!checkInOpen(event.starts, event.ends)) throw new MeetupError("Check-in opens 2 hours before the start.", 409);
  const s = setup();
  const code = verifyCode(doorKeyFor(s.doorSecret, event.address), event.online, String(input.code ?? ""));
  if (!code.ok) throw new MeetupError(code.reason, 403);
  const regs = await registrationsFor(event.address);
  if (!regs.some((r) => r.guest === guest.toBase58())) throw new MeetupError("Register for this event first.", 403);
  const eventKey = new PublicKey(event.address);
  return build("checkin", guest, checkinNonce(eventKey, guest), encodeCheckin({ guest: guest.toBase58(), event: event.address, at: Math.floor(Date.now() / 1000), method: code.method }), [
    `Check in at "${event.title}"`,
    "Your wallet pays the record's rent. This inks your stamp.",
  ]);
}

/** Re-checks a signed meetup transaction, makes sure SKR.site's co-signature is intact, then sends it to devnet. */
export async function relay(input: { kind: RecordKind; wallet: string; transaction: string }): Promise<{ signature: string; attestation: string; solscan: string; doorKey?: string; onlineCode?: string }> {
  const s = setup();
  const kind = input.kind;
  if (!["event", "registration", "checkin"].includes(kind)) throw new MeetupError("Unknown record type.");
  const payer = pubkey(input.wallet);
  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(String(input.transaction ?? ""), "base64"));
  } catch {
    throw new MeetupError("That isn't a valid transaction.");
  }
  const report = guardMeetupTx(tx, { kind, payer, issuer: s.issuer.publicKey, credential: s.credential, schema: s.schemas[kind] });
  const msgBytes = tx.message.serialize();
  const sigs = tx.signatures;
  if (!sigs[0] || sigs[0].every((b) => b === 0)) throw new MeetupError("The transaction isn't signed by your wallet.");
  if (!edOk(payer.toBytes(), msgBytes, sigs[0])) throw new MeetupError("Your wallet's signature doesn't match.");
  if (!sigs[1] || !edOk(s.issuer.publicKey.toBytes(), msgBytes, sigs[1])) throw new MeetupError("This transaction wasn't approved by SKR.site. Start again.");
  if (report.record.kind === "event") {
    const e = report.record.record;
    await checkHost(e.label, payer.toBase58());
  }
  const signature = await rpc(async (c) => {
    const sig = await c.sendRawTransaction(tx.serialize(), { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 });
    const bh = await c.getLatestBlockhash("confirmed");
    const conf = await c.confirmTransaction({ signature: sig, blockhash: tx.message.recentBlockhash, lastValidBlockHeight: bh.lastValidBlockHeight }, "confirmed");
    if (conf.value.err) throw new MeetupError("Devnet rejected the transaction.", 409);
    return sig;
  });
  const out: { signature: string; attestation: string; solscan: string; doorKey?: string; onlineCode?: string } = { signature, attestation: report.attestation, solscan: solscan("tx", signature, s.cluster) };
  // So the new visa / stamp / spot count shows at once on web and in the app.
  const eventAddr = report.record.kind === "event" ? report.attestation : report.record.record.event;
  forgetTtl(`meetup:stamps:${payer.toBase58()}`, `meetup:event:${eventAddr}`, "meetup:host:");
  if (report.record.kind === "event") {
    out.doorKey = doorKeyFor(s.doorSecret, report.attestation);
    out.onlineCode = onlineCode(out.doorKey);
  }
  return out;
}

function edOk(pub: Uint8Array, msg: Uint8Array, sig: Uint8Array): boolean {
  try {
    const x = Buffer.from(pub).toString("base64url");
    return edVerify(null, Buffer.from(msg), { key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" }, Buffer.from(sig));
  } catch {
    return false;
  }
}

/** The host proves it's them by signing the door message; we hand back the door key for that event. */
export async function openDoor(input: { wallet: string; message: string; signature: string }) {
  const s = setup();
  const host = pubkey(input.wallet);
  const parsed = parseDoorMessage(String(input.message ?? ""));
  if (!parsed) throw new MeetupError("That isn't an SKR.site door message.");
  if (Math.abs(Date.now() / 1000 - parsed.issuedAtSec) > 600) throw new MeetupError("That door signature is too old. Try again.");
  const event = await getEvent(parsed.label, parsed.slug, true);
  if (!event || event.address !== parsed.event) throw new MeetupError("That event wasn't found.", 404);
  if (event.host !== host.toBase58()) throw new MeetupError("Only the host can open the door.", 403);
  if (doorMessage(parsed.event, parsed.label, parsed.slug, parsed.issuedAtSec) !== input.message) throw new MeetupError("That isn't an SKR.site door message.");
  let sig: Uint8Array;
  try {
    const raw = String(input.signature ?? "");
    sig = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(raw) ? bs58.decode(raw) : Buffer.from(raw, "base64");
  } catch {
    throw new MeetupError("Bad signature.");
  }
  if (sig.length !== 64 || !edOk(host.toBytes(), new TextEncoder().encode(input.message), sig)) throw new MeetupError("The signature doesn't match your wallet.", 403);
  const doorKey = doorKeyFor(s.doorSecret, event.address);
  return { doorKey, onlineCode: onlineCode(doorKey), event: event.address };
}

export function meetupErrorStatus(e: unknown): { status: number; message: string } {
  if (e instanceof MeetupError) return { status: e.status, message: scrub(e.message) };
  if (e instanceof MeetupGuardError) return { status: 422, message: e.message };
  return { status: 502, message: "Something went wrong on our side. Nothing was signed." };
}
