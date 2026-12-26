import { describe, expect, it } from "vitest";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { guardMeetupTx, guardMeetupSimulationLogs, doorMessage, parseDoorMessage } from "@/app/lib/meetups/guard";
import {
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
  registrationNonce,
  schemaPda,
  type EventRecord,
  type RecordKind,
} from "@/app/lib/meetups/schema";
import { draftProblems, reservedNameIn, cleanLink, linkDomain, joinLabel, joinLinkOf, onlineLinks, onlineWhereLine, whereKindOf, whereProblem, type EventDraft } from "@/app/lib/meetups/rules";
import { currentWindow, onlineCode, qrCode, verifyCode, WINDOW_MS } from "@/app/lib/meetups/codes";
import { nextEntrant } from "@/app/lib/meetups/server";

const authority = Keypair.generate().publicKey;
const issuer = Keypair.generate();
const guest = Keypair.generate();
const credential = credentialPda(authority);
const schemas = { event: schemaPda(credential, "event"), registration: schemaPda(credential, "registration"), checkin: schemaPda(credential, "checkin") };
const blockhash = Keypair.generate().publicKey.toBase58();
const event = attestationPda(credential, schemas.event, eventNonce("moneysauce", "denver-meetup"));

function sasIx(kind: RecordKind, payer: PublicKey, nonce: PublicKey, data: Uint8Array, opts: { issuerWritable?: boolean; schema?: PublicKey; signer?: PublicKey; expiry?: number } = {}) {
  const schema = opts.schema ?? schemas[kind];
  return new TransactionInstruction({
    programId: SAS_PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: opts.signer ?? issuer.publicKey, isSigner: true, isWritable: Boolean(opts.issuerWritable) },
      { pubkey: credential, isSigner: false, isWritable: false },
      { pubkey: schema, isSigner: false, isWritable: false },
      { pubkey: attestationPda(credential, schema, nonce), isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: createAttestationData(nonce, data, opts.expiry ?? 0),
  });
}
function tx(payer: PublicKey, ixs: TransactionInstruction[]) {
  return new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message());
}
const regData = (who = guest.publicKey) => encodeRegistration({ guest: who.toBase58(), event: event.toBase58(), entrant: 3, at: 1_800_000_000 });
const regIx = (o = {}) => sasIx("registration", guest.publicKey, registrationNonce(event, 3), regData(), o);
const expect_ = (kind: RecordKind = "registration") => ({ kind, payer: guest.publicKey, issuer: issuer.publicKey, credential, schema: schemas[kind] });

describe("meetup guard", () => {
  it("accepts a register transaction: compute budget + one SAS record about the payer", () => {
    const r = guardMeetupTx(tx(guest.publicKey, [ComputeBudgetProgram.setComputeUnitLimit({ units: 40_000 }), regIx()]), expect_());
    expect(r.record.kind).toBe("registration");
    expect(r.attestation).toBe(attestationPda(credential, schemas.registration, registrationNonce(event, 3)).toBase58());
  });
  it("accepts a check-in and an event transaction", () => {
    const ck = encodeCheckin({ guest: guest.publicKey.toBase58(), event: event.toBase58(), at: 1, method: "qr" });
    expect(guardMeetupTx(tx(guest.publicKey, [sasIx("checkin", guest.publicKey, checkinNonce(event, guest.publicKey), ck)]), expect_("checkin")).record.kind).toBe("checkin");
    const base = { label: "moneysauce", slug: "denver-meetup", title: "Denver Seeker night", starts: 1_900_000_000, ends: 1_900_010_000, cap: 30, online: false, place: "Denver", about: "", links: [], flyer: "" };
    const rec: EventRecord = { host: guest.publicKey.toBase58(), ...base, fingerprint: eventFingerprint(base) };
    expect(guardMeetupTx(tx(guest.publicKey, [sasIx("event", guest.publicKey, eventNonce("moneysauce", "denver-meetup"), encodeEvent(rec))]), expect_("event")).record.kind).toBe("event");
  });
  it("rejects another program (a SOL transfer)", () => {
    const t = tx(guest.publicKey, [regIx(), SystemProgram.transfer({ fromPubkey: guest.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 })]);
    expect(() => guardMeetupTx(t, expect_())).toThrow(/isn't allowed/);
    const toIssuer = tx(guest.publicKey, [regIx(), SystemProgram.transfer({ fromPubkey: guest.publicKey, toPubkey: issuer.publicKey, lamports: 1 })]);
    expect(() => guardMeetupTx(toIssuer, expect_())).toThrow();
  });
  it("rejects an extra SAS instruction", () => {
    const second = sasIx("registration", guest.publicKey, registrationNonce(event, 4), regData());
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx(), second]), expect_())).toThrow(/Only one record/);
  });
  it("rejects a wrong fee payer", () => {
    const other = Keypair.generate().publicKey;
    expect(() => guardMeetupTx(tx(other, [regIx()]), expect_())).toThrow(/signers|fee payer/);
  });
  it("rejects a wrong issuer signer", () => {
    const fake = Keypair.generate().publicKey;
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx({ signer: fake })]), expect_())).toThrow(/issuer/);
  });
  it("rejects a writable issuer", () => {
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx({ issuerWritable: true })]), expect_())).toThrow(/issuer key must/);
  });
  it("rejects a third signer", () => {
    const extra = Keypair.generate().publicKey;
    const ix = new TransactionInstruction({ programId: SAS_PROGRAM, keys: [{ pubkey: extra, isSigner: true, isWritable: false }], data: Buffer.from([6]) });
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx(), ix]), expect_())).toThrow(/two signers/);
  });
  it("rejects a record about someone else", () => {
    const other = Keypair.generate().publicKey;
    const ix = sasIx("registration", guest.publicKey, registrationNonce(event, 3), regData(other));
    expect(() => guardMeetupTx(tx(guest.publicKey, [ix]), expect_())).toThrow(/your own wallet/);
  });
  it("rejects the wrong schema, an expiry and a high priority fee", () => {
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx({ schema: schemas.checkin })]), expect_())).toThrow(/record type/);
    expect(() => guardMeetupTx(tx(guest.publicKey, [regIx({ expiry: 5 })]), expect_())).toThrow(/expiry/);
    expect(() => guardMeetupTx(tx(guest.publicKey, [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 50_000_000 }), regIx()]), expect_())).toThrow(/Priority fee/);
  });
  it("refuses simulations that touch other programs or call System directly", () => {
    expect(() => guardMeetupSimulationLogs(["Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [1]"])).toThrow();
    expect(() => guardMeetupSimulationLogs(["Program 11111111111111111111111111111111 invoke [1]"])).toThrow();
    expect(() => guardMeetupSimulationLogs([`Program ${SAS_PROGRAM.toBase58()} invoke [1]`, "Program 11111111111111111111111111111111 invoke [2]"])).not.toThrow();
  });
});

describe("records", () => {
  it("round-trips event, registration and check-in data", () => {
    const base = { label: "a", slug: "abc", title: "T", starts: 1, ends: 2, cap: 9, online: true, place: "", about: "hi ✨", links: ["https://x.com/a"], flyer: "" };
    const rec: EventRecord = { host: guest.publicKey.toBase58(), ...base, fingerprint: eventFingerprint(base) };
    expect(decodeEvent(encodeEvent(rec))).toEqual(rec);
    expect(decodeRegistration(regData()).entrant).toBe(3);
    expect(decodeCheckin(encodeCheckin({ guest: guest.publicKey.toBase58(), event: event.toBase58(), at: 7, method: "code" })).method).toBe("code");
  });
  it("puts the subject where the server's memcmp filter reads it", () => {
    const d = regData();
    expect(Buffer.from(d.subarray(4, 36)).equals(guest.publicKey.toBuffer())).toBe(true);
    expect(Buffer.from(d.subarray(40, 72)).equals(event.toBuffer())).toBe(true);
  });
});

describe("cap", () => {
  it("hands out the lowest free number and stops at the cap", () => {
    expect(nextEntrant(3, [])).toBe(1);
    expect(nextEntrant(3, [1, 3])).toBe(2);
    expect(nextEntrant(3, [1], [2])).toBe(3);
    expect(nextEntrant(3, [1, 2, 3])).toBeNull();
    expect(nextEntrant(2, [1], [2])).toBeNull();
  });
  it("gives each entrant number its own record address", () => {
    expect(registrationNonce(event, 1).equals(registrationNonce(event, 2))).toBe(false);
    expect(registrationNonce(event, 1).equals(registrationNonce(event, 1))).toBe(true);
  });
});

describe("rules", () => {
  const now = 1_800_000_000;
  const ok: EventDraft = { title: "Denver Seeker night", slug: "denver-seeker", starts: now + 86400, ends: now + 90000, cap: 30, online: false, place: "Denver", about: "", links: [], flyer: "" };
  it("accepts a normal draft", () => expect(draftProblems(ok, now)).toEqual([]));
  it("blocks reserved names in titles, slugs and places", () => {
    expect(reservedNameIn("Breakpoint 2026 afterparty")).toBe("breakpoint");
    expect(reservedNameIn("SOLANA-MOBILE meetup")).toBe("solana mobile");
    expect(draftProblems({ ...ok, title: "Official Solana Foundation night" }, now).join()).toMatch(/can't use/);
    expect(draftProblems({ ...ok, slug: "breakpoint-denver" }, now).join()).toMatch(/can't use/);
    expect(draftProblems({ ...ok, slug: "scan" }, now).join()).toMatch(/taken/);
  });
  it("checks caps, times and links", () => {
    expect(draftProblems({ ...ok, cap: 1 }, now).join()).toMatch(/Spots/);
    expect(draftProblems({ ...ok, ends: ok.starts - 1 }, now).join()).toMatch(/after the start/);
    expect(draftProblems({ ...ok, links: ["http://phish.example"] }, now).join()).toMatch(/https/);
    expect(cleanLink("https://user:pw@x.com")).toBeNull();
    expect(linkDomain("https://www.lu.ma/abc")).toBe("lu.ma");
  });
});

describe("online meetups: where guests join", () => {
  it("reads the kind from the real domain and path", () => {
    expect(whereKindOf("https://x.com/i/spaces/1YpKkZWjlqVGj")).toBe("space");
    expect(whereKindOf("https://twitter.com/i/spaces/1abc")).toBe("space");
    expect(whereKindOf("https://www.x.com/i/spaces/1abc")).toBe("space");
    expect(whereKindOf("https://x.com/seeker/status/123")).toBe("x");
    expect(whereKindOf("https://x.com/i/communities/123")).toBe("x");
    expect(whereKindOf("https://x.com/i/spaceship")).toBe("x");
    expect(whereKindOf("https://discord.gg/abc")).toBe("discord");
    expect(whereKindOf("https://discord.com/invite/abc")).toBe("discord");
    expect(whereKindOf("https://chat.cherry.fun/@seekerclub")).toBe("cherry");
    expect(whereKindOf("https://chat.cherry.fun.evil.example/@seekerclub")).toBe("other");
    expect(whereKindOf("https://lu.ma/abc")).toBe("other");
  });
  it("does not mistake lookalike domains for X or Discord", () => {
    expect(whereKindOf("https://x.com.evil.example/i/spaces/1")).toBe("other");
    expect(whereKindOf("https://notx.com/i/spaces/1")).toBe("other");
    expect(whereKindOf("https://discord.gg.evil.example/abc")).toBe("other");
    expect(whereKindOf("http://x.com/i/spaces/1")).toBe("other");
  });
  it("labels the Join button", () => {
    expect(joinLabel("https://x.com/i/spaces/1abc")).toBe("Join the Space");
    expect(joinLabel("https://twitter.com/seeker")).toBe("Join on X");
    expect(joinLabel("https://discord.gg/abc")).toBe("Join on Discord");
    expect(joinLabel("https://chat.cherry.fun/@seekerclub")).toBe("Join on Cherry");
    expect(joinLabel("https://meet.jit.si/abc")).toBe("Join on meet.jit.si");
  });
  it("uses the first link of an online event, https only", () => {
    expect(joinLinkOf({ online: true, links: ["https://x.com/i/spaces/1abc", "https://lu.ma/x"] })).toBe("https://x.com/i/spaces/1abc");
    expect(joinLinkOf({ online: false, links: ["https://x.com/i/spaces/1abc"] })).toBeNull();
    expect(joinLinkOf({ online: true, links: [] })).toBeNull();
    expect(joinLinkOf({ online: true, links: ["javascript:alert(1)"] })).toBeNull();
  });
  it("names the online place on the event page from the first link", () => {
    expect(onlineWhereLine({ online: true, links: ["https://x.com/i/spaces/1abc"] })).toBe("Online · X Space");
    expect(onlineWhereLine({ online: true, links: ["https://x.com/seeker/status/1"] })).toBe("Online · X");
    expect(onlineWhereLine({ online: true, links: ["https://discord.gg/abc"] })).toBe("Online · Discord");
    expect(onlineWhereLine({ online: true, links: ["https://www.lu.ma/abc"] })).toBe("Online · lu.ma");
    expect(onlineWhereLine({ online: true, links: [] })).toBe("Online");
    expect(onlineWhereLine({ online: true, links: ["javascript:alert(1)"] })).toBe("Online");
  });
  it("checks the Where link loosely against the chosen kind", () => {
    expect(whereProblem("space", "https://x.com/i/spaces/1abc")).toBeNull();
    expect(whereProblem("space", "https://x.com/seeker/status/1")).toMatch(/isn't a Space/);
    expect(whereProblem("space", "https://discord.gg/abc")).toMatch(/x\.com/);
    expect(whereProblem("x", "https://twitter.com/seeker/status/1")).toBeNull();
    expect(whereProblem("x", "https://discord.gg/abc")).toMatch(/x\.com/);
    expect(whereProblem("discord", "https://discord.com/invite/abc")).toBeNull();
    expect(whereProblem("discord", "https://x.com/seeker")).toMatch(/discord/);
    expect(whereProblem("cherry", "https://chat.cherry.fun/@seekerclub")).toBeNull();
    expect(whereProblem("cherry", "https://discord.gg/abc")).toMatch(/cherry\.fun/);
    expect(whereProblem("other", "https://anything.example/room")).toBeNull();
    expect(whereProblem("space", "")).toBeNull();
    expect(whereProblem("space", "http://x.com/i/spaces/1")).toBeNull();
  });
  it("stores the Where link first", () => {
    expect(onlineLinks(" https://x.com/i/spaces/1 ", "https://lu.ma/x")).toEqual(["https://x.com/i/spaces/1", "https://lu.ma/x"]);
    expect(onlineLinks("", "https://lu.ma/x")).toEqual(["https://lu.ma/x"]);
  });
});

describe("door codes", () => {
  const key = "ab".repeat(32);
  it("accepts the current QR code and the one just before, not older", () => {
    const t = 1_800_000_000_000;
    const w = currentWindow(t);
    expect(verifyCode(key, false, qrCode(key, w), t).ok).toBe(true);
    expect(verifyCode(key, false, qrCode(key, w - 1), t).ok).toBe(true);
    expect(verifyCode(key, false, qrCode(key, w - 2), t).ok).toBe(false);
    expect(verifyCode(key, false, qrCode(key, w), t + 3 * WINDOW_MS).ok).toBe(false);
  });
  it("online events use the fixed check-in code, case-insensitive", () => {
    const code = onlineCode(key);
    expect(verifyCode(key, true, code.toLowerCase()).ok).toBe(true);
    expect(verifyCode(key, true, "ZZZZZZ").ok).toBe(false);
    expect(verifyCode("cd".repeat(32), true, code).ok).toBe(false);
  });
  it("door message round-trips and refuses edited text", () => {
    const m = doorMessage(event.toBase58(), "moneysauce", "denver-meetup", 1_800_000_000);
    expect(parseDoorMessage(m)?.slug).toBe("denver-meetup");
    expect(parseDoorMessage(m.replace("It can't move funds.", "Send 1 SOL."))).toBeNull();
  });
});
