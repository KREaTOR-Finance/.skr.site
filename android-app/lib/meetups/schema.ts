// Shared with the website (skr-v1/app/lib/meetups/schema.ts). Keep the two copies identical.
// Host a meetup: on-chain record layouts for the official Solana Attestation Service (SAS).
// Pure (web3.js + hashes only), shared by the server, the website and the app (identical copy in the app's lib/meetups/).
//
// One SKR.site credential holds three schemas. Every record is an SAS attestation:
//   event:        written when a host publishes; subject = host wallet; the host pays the rent.
//   registration: written when a guest registers; one record per entrant number, so the cap can't be passed.
//   check-in:     written at the door; one record per guest per event.
import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha256";
import { PublicKey } from "@solana/web3.js";

export const SAS_PROGRAM = new PublicKey("22zoJMtdu4tQc2PzL74ZUT7FrwgB1Udec8DdW4yw4BdG");
export const CREATE_ATTESTATION_IX = 6;
export const ATTESTATION_ACCOUNT = 2;

export const CREDENTIAL_NAME = "skr-site-meetups";
export const SCHEMA_VERSION = 1;
export type RecordKind = "event" | "registration" | "checkin";

/** SAS layout codes: 0 U8, 1 U16, 8 I64, 12 String, 13 VecU8. */
export const SCHEMAS: Record<RecordKind, { name: string; description: string; layout: number[]; fields: string[] }> = {
  event: {
    name: "skr-meetup-event",
    description: "A community meetup hosted on SKR.site. Subject: host wallet.",
    layout: [13, 12, 12, 12, 8, 8, 1, 0, 12, 12, 12, 12, 13],
    fields: ["host", "label", "slug", "title", "starts", "ends", "cap", "mode", "place", "about", "links", "flyer", "fingerprint"],
  },
  registration: {
    name: "skr-meetup-registration",
    description: "A guest registered for an SKR.site meetup. Subject: guest wallet.",
    layout: [13, 13, 1, 8],
    fields: ["guest", "event", "entrant", "at"],
  },
  checkin: {
    name: "skr-meetup-checkin",
    description: "A guest checked in at an SKR.site meetup. Subject: guest wallet.",
    layout: [13, 13, 8, 0],
    fields: ["guest", "event", "at", "method"],
  },
};

export function credentialPda(authority: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("credential"), authority.toBuffer(), Buffer.from(CREDENTIAL_NAME)], SAS_PROGRAM)[0];
}
export function schemaPda(credential: PublicKey, kind: RecordKind): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("schema"), credential.toBuffer(), Buffer.from(SCHEMAS[kind].name), Buffer.from([SCHEMA_VERSION])], SAS_PROGRAM)[0];
}
export function attestationPda(credential: PublicKey, schema: PublicKey, nonce: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("attestation"), credential.toBuffer(), schema.toBuffer(), nonce.toBuffer()], SAS_PROGRAM)[0];
}

const hashKey = (s: string) => new PublicKey(sha256(new TextEncoder().encode(s)));
/** The event's nonce comes from its address, so <host>.skr.site/<slug> always points at one record. */
export const eventNonce = (label: string, slug: string) => hashKey(`skr-meetup-event:${label}/${slug}`);
/** Entrant numbers are separate records: two guests can never hold the same number, so the cap holds on-chain. */
export const registrationNonce = (event: PublicKey, entrant: number) => hashKey(`skr-meetup-reg:${event.toBase58()}:${entrant}`);
/** One check-in per guest per event. */
export const checkinNonce = (event: PublicKey, guest: PublicKey) => hashKey(`skr-meetup-checkin:${event.toBase58()}:${guest.toBase58()}`);

// ---------- data encoding (u32 length prefixes, little endian, as SAS validates) ----------

class Writer {
  parts: Buffer[] = [];
  u8(v: number) {
    this.parts.push(Buffer.from([v & 0xff]));
  }
  u16(v: number) {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(v, 0);
    this.parts.push(b);
  }
  i64(v: number) {
    this.parts.push(i64le(BigInt(Math.floor(v))));
  }
  bytes(v: Uint8Array) {
    const n = Buffer.alloc(4);
    n.writeUInt32LE(v.length, 0);
    this.parts.push(n, Buffer.from(v));
  }
  str(v: string) {
    this.bytes(new TextEncoder().encode(v));
  }
  done() {
    return Buffer.concat(this.parts);
  }
}

class Reader {
  o = 0;
  constructor(private b: Buffer) {}
  need(n: number) {
    if (this.o + n > this.b.length) throw new Error("Record data is too short.");
  }
  u8() {
    this.need(1);
    return this.b.readUInt8(this.o++);
  }
  u16() {
    this.need(2);
    const v = this.b.readUInt16LE(this.o);
    this.o += 2;
    return v;
  }
  i64() {
    this.need(8);
    const v = Number(this.b.readBigInt64LE(this.o));
    this.o += 8;
    return v;
  }
  bytes() {
    this.need(4);
    const n = this.b.readUInt32LE(this.o);
    this.o += 4;
    this.need(n);
    const v = this.b.subarray(this.o, this.o + n);
    this.o += n;
    return v;
  }
  str() {
    return new TextDecoder("utf-8", { fatal: true }).decode(this.bytes());
  }
  end() {
    if (this.o !== this.b.length) throw new Error("Record data has extra bytes.");
  }
}

export interface EventRecord {
  host: string;
  label: string;
  slug: string;
  title: string;
  starts: number;
  ends: number;
  cap: number;
  online: boolean;
  place: string;
  about: string;
  links: string[];
  flyer: string;
  /** sha256 of the details, so the signed record pins exactly what the host published. */
  fingerprint: string;
}
export interface RegistrationRecord {
  guest: string;
  event: string;
  entrant: number;
  at: number;
}
export interface CheckinRecord {
  guest: string;
  event: string;
  at: number;
  method: "qr" | "code";
}

export function eventFingerprint(e: Omit<EventRecord, "fingerprint" | "host">): string {
  const text = [e.label, e.slug, e.title, e.starts, e.ends, e.cap, e.online ? 1 : 0, e.place, e.about, e.links.join("\n"), e.flyer].join("\u0000");
  return Buffer.from(sha256(new TextEncoder().encode(text))).toString("hex");
}

export function encodeEvent(e: EventRecord): Buffer {
  const w = new Writer();
  w.bytes(new PublicKey(e.host).toBuffer());
  w.str(e.label);
  w.str(e.slug);
  w.str(e.title);
  w.i64(e.starts);
  w.i64(e.ends);
  w.u16(e.cap);
  w.u8(e.online ? 1 : 0);
  w.str(e.place);
  w.str(e.about);
  w.str(e.links.join("\n"));
  w.str(e.flyer);
  w.bytes(Buffer.from(e.fingerprint, "hex"));
  return w.done();
}
export function decodeEvent(data: Uint8Array): EventRecord {
  const r = new Reader(Buffer.from(data));
  const host = new PublicKey(r.bytes()).toBase58();
  const out: EventRecord = {
    host,
    label: r.str(),
    slug: r.str(),
    title: r.str(),
    starts: r.i64(),
    ends: r.i64(),
    cap: r.u16(),
    online: r.u8() === 1,
    place: r.str(),
    about: r.str(),
    links: r.str().split("\n").filter(Boolean),
    flyer: r.str(),
    fingerprint: Buffer.from(r.bytes()).toString("hex"),
  };
  r.end();
  return out;
}

export function encodeRegistration(x: RegistrationRecord): Buffer {
  const w = new Writer();
  w.bytes(new PublicKey(x.guest).toBuffer());
  w.bytes(new PublicKey(x.event).toBuffer());
  w.u16(x.entrant);
  w.i64(x.at);
  return w.done();
}
export function decodeRegistration(data: Uint8Array): RegistrationRecord {
  const r = new Reader(Buffer.from(data));
  const out = { guest: new PublicKey(r.bytes()).toBase58(), event: new PublicKey(r.bytes()).toBase58(), entrant: r.u16(), at: r.i64() };
  r.end();
  return out;
}

export function encodeCheckin(x: CheckinRecord): Buffer {
  const w = new Writer();
  w.bytes(new PublicKey(x.guest).toBuffer());
  w.bytes(new PublicKey(x.event).toBuffer());
  w.i64(x.at);
  w.u8(x.method === "code" ? 1 : 0);
  return w.done();
}
export function decodeCheckin(data: Uint8Array): CheckinRecord {
  const r = new Reader(Buffer.from(data));
  const out: CheckinRecord = { guest: new PublicKey(r.bytes()).toBase58(), event: new PublicKey(r.bytes()).toBase58(), at: r.i64(), method: r.u8() === 1 ? "code" : "qr" };
  r.end();
  return out;
}

// ---------- attestation accounts ----------

/** Account layout: discriminator(1) nonce(32) credential(32) schema(32) data(u32 + bytes) signer(32) expiry(i64) token(32). */
export const OFFSET = { schema: 65, dataLen: 97, data: 101, subject: 105, event: 141 } as const;

export interface AttestationAccount {
  nonce: string;
  credential: string;
  schema: string;
  data: Buffer;
  signer: string;
  expiry: number;
}

export function parseAttestation(raw: Uint8Array): AttestationAccount {
  const b = Buffer.from(raw);
  if (b.length < OFFSET.data || b[0] !== ATTESTATION_ACCOUNT) throw new Error("Not an attestation account.");
  const len = b.readUInt32LE(OFFSET.dataLen);
  const end = OFFSET.data + len;
  if (b.length < end + 72) throw new Error("Attestation account is too short.");
  return {
    nonce: new PublicKey(b.subarray(1, 33)).toBase58(),
    credential: new PublicKey(b.subarray(33, 65)).toBase58(),
    schema: new PublicKey(b.subarray(65, 97)).toBase58(),
    data: Buffer.from(b.subarray(OFFSET.data, end)),
    signer: new PublicKey(b.subarray(end, end + 32)).toBase58(),
    expiry: Number(b.readBigInt64LE(end + 32)),
  };
}

/** Little-endian i64 written as two u32 halves (works with every Buffer polyfill). */
function i64le(v: bigint): Buffer {
  const u = BigInt.asUintN(64, v);
  const b = Buffer.alloc(8);
  b.writeUInt32LE(Number(u & BigInt(0xffffffff)), 0);
  b.writeUInt32LE(Number(u >> BigInt(32)), 4);
  return b;
}

/** Instruction data for SAS CreateAttestation: [6][nonce 32][u32 len][data][i64 expiry]. */
export function createAttestationData(nonce: PublicKey, data: Uint8Array, expiry = 0): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32LE(data.length, 0);
  const exp = i64le(BigInt(expiry));
  return Buffer.concat([Buffer.from([CREATE_ATTESTATION_IX]), nonce.toBuffer(), len, Buffer.from(data), exp]);
}

export function parseCreateAttestationData(data: Uint8Array): { nonce: PublicKey; data: Buffer; expiry: number } {
  const b = Buffer.from(data);
  if (b.length < 1 + 32 + 4 + 8 || b[0] !== CREATE_ATTESTATION_IX) throw new Error("Not an SAS create-attestation instruction.");
  const nonce = new PublicKey(b.subarray(1, 33));
  const len = b.readUInt32LE(33);
  if (b.length !== 37 + len + 8) throw new Error("Bad create-attestation length.");
  return { nonce, data: Buffer.from(b.subarray(37, 37 + len)), expiry: Number(b.readBigInt64LE(37 + len)) };
}

/** Solscan link for devnet or mainnet. */
export function solscan(kind: "tx" | "account", id: string, cluster: "devnet" | "mainnet"): string {
  return `https://solscan.io/${kind}/${id}${cluster === "devnet" ? "?cluster=devnet" : ""}`;
}
