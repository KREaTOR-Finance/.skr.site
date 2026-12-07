import { describe, expect, it } from "vitest";
import { Buffer } from "buffer";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import {
  ANS_PROGRAM, SKR_PARENT, computeBudgetIxs, createRecordIx, encodeCreateData, encodeUpdateData, hashedName, nameAccount,
  paddedValue, recordAccount, recordInstructions, updateRecordIx,
} from "../app/lib/passportEdit/ans";
import { GuardError, guardPassportEdit, guardSimulationLogs } from "../app/lib/passportEdit/guard";
import { checkEditOwner } from "../app/lib/passportEdit/owner";
import { normalizeRecordInput, plainProfileLink, socialLinks } from "../app/lib/passportEdit/records";

// Reference: mainnet tx 26r9KZTNqy1up1J35sfxHQoeu6XGyFFdHP3H5JXEYHJc61Wp5CaP9FiHNesLAwVezDU7mJQ3uig1H9rBM934ycz6,
// made by the AllDomains app, creating and writing the SOL record of stormheartlycan.solana.
const ROOT = new PublicKey("3mX9b4AZaQehNoQGfckVcmgmA6bkBoFcbLj9RMmMyNcU");
const CREATE_HEX = "181ec828051c077720000000fc838b1dd208dc16608017110a9db3364f5abdf23db0a3f320e00be4b0efc83240000000010000000000000000";
const UPDATE_HEX = "dbc858b09e3ffd7f20000000fc838b1dd208dc16608017110a9db3364f5abdf23db0a3f320e00be4b0efc832000000002c000000415a74725a6b38663358505a4b5742685733654d71375278794c415674524441474e75384566466f7958707a";

describe("AllDomains derivation and encoding (matches mainnet)", () => {
  it("derives the .skr parent and record accounts like tldparser", () => {
    expect(nameAccount(hashedName(".skr"), ROOT).toBase58()).toBe(SKR_PARENT.toBase58());
    const solana = nameAccount(hashedName(".solana"), ROOT);
    const domain = nameAccount(hashedName("stormheartlycan"), solana);
    expect(domain.toBase58()).toBe("BYcKCeuSZTmH1FBvued9UTVchDso7JGv9B7RwQNyRbng");
    const hashed = hashedName("\x01SOL");
    expect(hashed.toString("hex")).toBe("fc838b1dd208dc16608017110a9db3364f5abdf23db0a3f320e00be4b0efc832");
    expect(nameAccount(hashed, domain).toBase58()).toBe("EjFYMBzJLVSCH3SjMV8B1qU4EUX1UHJpBYNd8YZZmWps");
  });
  it("encodes Create and Update byte for byte", () => {
    const hashed = hashedName("\x01SOL");
    expect(encodeCreateData(hashed, 64).toString("hex")).toBe(CREATE_HEX);
    expect(encodeUpdateData(hashed, Buffer.from("AZtrZk8f3XPZKWBhW3eMq7RxyLAVtRDAGNu8EfFoyXpz")).toString("hex")).toBe(UPDATE_HEX);
  });
  it("zero-pads values and refuses ones that don't fit", () => {
    expect(paddedValue("ab", 4).toString("hex")).toBe("61620000");
    expect(() => paddedValue("abcde", 4)).toThrow();
  });
  it("only creates missing records and skips clearing a missing one", () => {
    const owner = Keypair.generate().publicKey;
    const { instructions, creates } = recordInstructions(owner, "moneysauce", [
      { record: "Twitter", value: "skr" }, { record: "Github", value: "" }, { record: "Pic", value: "https://x.y/a.png" },
    ], { Pic: { exists: true, space: 64 } }, () => 64);
    expect(creates).toEqual(["Twitter"]);
    expect(instructions).toHaveLength(3);
  });
});

function tx(owner: PublicKey, ixs: TransactionInstruction[], payer = owner) {
  return new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: "11111111111111111111111111111111", instructions: ixs }).compileToV0Message());
}

describe("transaction allowlist guard", () => {
  const owner = Keypair.generate().publicKey;
  const good = [...computeBudgetIxs(80_000), createRecordIx(owner, "moneysauce", "Twitter", 64), updateRecordIx(owner, "moneysauce", "Twitter", "skrsite", 64)];
  it("accepts compute budget + this name's record create/update", () => {
    const r = guardPassportEdit(tx(owner, good), owner, "moneysauce");
    expect(r.writes).toEqual([{ record: "Twitter", create: true, space: 64, value: "skrsite" }]);
  });
  it("refuses a SOL transfer", () => {
    const steal = SystemProgram.transfer({ fromPubkey: owner, toPubkey: Keypair.generate().publicKey, lamports: 1 });
    expect(() => guardPassportEdit(tx(owner, [...good, steal]), owner, "moneysauce")).toThrow(GuardError);
  });
  it("refuses any other program", () => {
    const other = new TransactionInstruction({ programId: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"), keys: [], data: Buffer.from([3]) });
    expect(() => guardPassportEdit(tx(owner, [...good, other]), owner, "moneysauce")).toThrow(/isn't allowed/);
  });
  it("refuses another name's records, another payer, extra signers and odd compute", () => {
    expect(() => guardPassportEdit(tx(owner, good), owner, "raven")).toThrow(GuardError);
    const other = Keypair.generate().publicKey;
    expect(() => guardPassportEdit(tx(owner, good, other), owner, "moneysauce")).toThrow(GuardError);
    const ix2 = updateRecordIx(owner, "moneysauce", "Github", "x", 64);
    ix2.keys.push({ pubkey: other, isSigner: true, isWritable: false });
    expect(() => guardPassportEdit(tx(owner, [ix2]), owner, "moneysauce")).toThrow(GuardError);
    const pricey = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000_000 });
    expect(() => guardPassportEdit(tx(owner, [pricey, ...good.slice(2)]), owner, "moneysauce")).toThrow(/too high/);
    const ANSother = new TransactionInstruction({ programId: ANS_PROGRAM, keys: [], data: Buffer.from("a5cc3c62860f5386", "hex") });
    expect(() => guardPassportEdit(tx(owner, [ANSother]), owner, "moneysauce")).toThrow(/Only AllDomains record/);
  });
  it("refuses partial-offset updates", () => {
    const ix = updateRecordIx(owner, "moneysauce", "Github", "x", 64);
    Buffer.from(ix.data).writeUInt32LE(4, 44);
    const bad = new TransactionInstruction({ ...ix, data: (() => { const d = Buffer.from(ix.data); d.writeUInt32LE(4, 44); return d; })() });
    expect(() => guardPassportEdit(tx(owner, [bad]), owner, "moneysauce")).toThrow(/whole record/);
  });
  it("checks simulation logs for programs", () => {
    expect(() => guardSimulationLogs([`Program ${ANS_PROGRAM.toBase58()} invoke [1]`, "Program 11111111111111111111111111111111 invoke [2]"])).not.toThrow();
    expect(() => guardSimulationLogs(["Program 11111111111111111111111111111111 invoke [1]"])).toThrow();
    expect(() => guardSimulationLogs(["Program TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA invoke [2]"])).toThrow();
  });
  it("uses the record accounts of the right name", () => {
    expect(recordAccount("moneysauce", "Pic").parent.toBase58()).toBe(nameAccount(hashedName("moneysauce"), SKR_PARENT).toBase58());
  });
});

describe("owner check", () => {
  const w = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa";
  it("allows only the on-chain owner of an unwrapped, live name", () => {
    expect(checkEditOwner({ domain: "a.skr", wallet: w, owner: w }).ok).toBe(true);
    expect(checkEditOwner({ domain: "a.skr", wallet: w, owner: "8".repeat(43) })).toMatchObject({ ok: false, reason: "not-owner" });
    expect(checkEditOwner({ domain: "a.skr", wallet: w, owner: w, wrapped: true })).toMatchObject({ reason: "wrapped" });
    expect(checkEditOwner({ domain: "a.skr", wallet: w })).toMatchObject({ reason: "unclaimed" });
    expect(checkEditOwner({ domain: "a.skr", wallet: w, owner: w, expiresAtMs: 1, now: Date.now() })).toMatchObject({ reason: "expired" });
    expect(checkEditOwner({ domain: "a.skr", wallet: "nope", owner: w })).toMatchObject({ reason: "bad-wallet" });
  });
});

describe("record values", () => {
  it("normalizes handles and refuses junk", () => {
    expect(normalizeRecordInput("Twitter", "https://x.com/miester")).toEqual({ ok: true, value: "miester" });
    expect(normalizeRecordInput("Telegram", "@skr_site")).toEqual({ ok: true, value: "skr_site" });
    expect(normalizeRecordInput("Twitter", "bad handle!").ok).toBe(false);
    expect(normalizeRecordInput("Pic", "javascript:alert(1)").ok).toBe(false);
    expect(normalizeRecordInput("Url", "https://my-hosted-site.example").ok).toBe(false);
    expect(normalizeRecordInput("Github", "").ok).toBe(true);
  });
  it("shows plain profile links only", () => {
    expect(plainProfileLink("https://github.com/x")).toBeDefined();
    expect(plainProfileLink("http://github.com/x")).toBeUndefined();
    expect(plainProfileLink("https://evil.site")).toBeUndefined();
    expect(socialLinks({ Twitter: "@a_b", Url: "https://ipfs.io/ipfs/x", Discord: "me.me" }).map((l) => l.text)).toEqual(["@a_b", "me.me"]);
  });
});

describe("cross-check with AllDomains' official parser (@onsol/tldparser)", () => {
  it("derives the same record accounts as getDomainKey", async () => {
    const { getDomainKey } = await import("@onsol/tldparser");
    for (const r of ["Pic", "Twitter", "Github", "Telegram", "Discord", "Email", "Url"] as const) {
      const official = await getDomainKey(`${r}.moneysauce.skr`, true);
      expect(recordAccount("moneysauce", r).pubkey.toBase58()).toBe(official.pubkey.toBase58());
    }
    const name = await getDomainKey("moneysauce.skr");
    expect(recordAccount("moneysauce", "Pic").parent.toBase58()).toBe(name.pubkey.toBase58());
  });
});
