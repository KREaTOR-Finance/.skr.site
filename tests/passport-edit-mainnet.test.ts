// Our AllDomains record instructions vs. real mainnet AllDomains record transactions (fetched via Helius).
// Fixture: tests/fixtures/alldomains-mainnet-records.json (SOL.stormheartlycan.solana, same AllDomains program
// and same instruction layouts SKR.site uses for record.skr.name.skr).
import { describe, expect, it } from "vitest";
import { Buffer } from "buffer";
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { GuardError, guardPassportEdit } from "../app/lib/passportEdit/guard";
import { ANS_PROGRAM, computeBudgetIxs, createRecordIx, updateRecordIx, encodeCreateData, encodeUpdateData, hashedName, nameAccount } from "../app/lib/passportEdit/ans";
import fixture from "./fixtures/alldomains-mainnet-records.json";

const ROOT = new PublicKey("3mX9b4AZaQehNoQGfckVcmgmA6bkBoFcbLj9RMmMyNcU");
const parentDomain = nameAccount(hashedName("stormheartlycan"), nameAccount(hashedName(".solana"), ROOT));
const recordHashed = hashedName("\x01SOL");
const record = nameAccount(recordHashed, parentDomain);
const SYSTEM = "11111111111111111111111111111111";

describe("record instructions match mainnet AllDomains transactions byte for byte", () => {
  it("uses the accounts the mainnet transactions use", () => {
    expect(parentDomain.toBase58()).toBe("BYcKCeuSZTmH1FBvued9UTVchDso7JGv9B7RwQNyRbng");
    expect(record.toBase58()).toBe("EjFYMBzJLVSCH3SjMV8B1qU4EUX1UHJpBYNd8YZZmWps");
    expect(fixture.transactions.length).toBeGreaterThanOrEqual(2);
  });

  for (const t of fixture.transactions) {
    for (const r of t.recordInstructions) {
      it(`${r.kind} in ${t.signature.slice(0, 8)}…`, () => {
        const data = Buffer.from(r.data, "hex");
        const owner = new PublicKey(r.accounts[0].k);
        if (r.kind === "create") {
          const space = data.readUInt32LE(44);
          expect(space).toBe(64);
          expect(encodeCreateData(recordHashed, space).toString("hex")).toBe(r.data);
          const ours = [
            { pubkey: owner, isSigner: true, isWritable: true },
            { pubkey: owner, isSigner: true, isWritable: true },
            { pubkey: record, isSigner: false, isWritable: true },
            { pubkey: new PublicKey(SYSTEM), isSigner: false, isWritable: false },
            { pubkey: parentDomain, isSigner: false, isWritable: false },
            { pubkey: owner, isSigner: true, isWritable: true },
            { pubkey: new PublicKey(SYSTEM), isSigner: false, isWritable: false },
          ];
          expect(ours.map((k) => ({ k: k.pubkey.toBase58(), signer: k.isSigner, writable: k.isWritable }))).toEqual(r.accounts);
        } else {
          // AllDomains writes the value as given; SKR.site additionally zero-pads to the record's space.
          const len = data.readUInt32LE(48);
          const value = data.subarray(52, 52 + len);
          expect(encodeUpdateData(recordHashed, value).toString("hex")).toBe(r.data);
          const ours = [
            { pubkey: owner, isSigner: true, isWritable: true },
            { pubkey: record, isSigner: false, isWritable: true },
            { pubkey: new PublicKey(SYSTEM), isSigner: false, isWritable: false },
            { pubkey: parentDomain, isSigner: false, isWritable: false },
          ];
          expect(ours.map((k) => ({ k: k.pubkey.toBase58(), signer: k.isSigner, writable: k.isWritable }))).toEqual(r.accounts);
        }
        expect(ANS_PROGRAM.toBase58()).toBe("ALTNSZ46uaAUU7XUV6awvdorLGqAsPwa9shm7h4uP2FK");
      });
    }
  }

  it("the mainnet transactions carry an AllDomains app fee transfer that SKR.site never adds", () => {
    for (const t of fixture.transactions) expect(t.topLevelPrograms).toContain(SYSTEM);
  });
});

describe("guard: account roles match the mainnet layouts", () => {
  const owner = Keypair.generate().publicKey;
  const flip = (ix: TransactionInstruction, keyIndex: number, patch: { isWritable?: boolean; isSigner?: boolean }) =>
    new TransactionInstruction({ programId: ix.programId, data: ix.data, keys: ix.keys.map((k, i) => (i === keyIndex ? { ...k, ...patch } : k)) });
  const build = (ixs: TransactionInstruction[]) =>
    new VersionedTransaction(new TransactionMessage({ payerKey: owner, recentBlockhash: "11111111111111111111111111111111", instructions: ixs }).compileToV0Message());

  it("accepts SKR.site's own create + update for moneysauce", () => {
    expect(() => guardPassportEdit(build([...computeBudgetIxs(80_000), createRecordIx(owner, "moneysauce", "Pic", 200), updateRecordIx(owner, "moneysauce", "Pic", "https://www.skr.site/brand/raven-s.jpg", 200)]), owner, "moneysauce")).not.toThrow();
  });
  it("refuses an update whose parent or System account is writable", () => {
    const u = updateRecordIx(owner, "moneysauce", "Twitter", "a", 64);
    expect(() => guardPassportEdit(build([flip(u, 3, { isWritable: true })]), owner, "moneysauce")).toThrow(GuardError);
    expect(() => guardPassportEdit(build([flip(u, 2, { isWritable: true })]), owner, "moneysauce")).toThrow(GuardError);
  });
  it("refuses a create whose parent or System accounts are writable", () => {
    const c = createRecordIx(owner, "moneysauce", "Twitter", 64);
    const u = updateRecordIx(owner, "moneysauce", "Twitter", "a", 64);
    for (const i of [3, 4, 6]) expect(() => guardPassportEdit(build([flip(c, i, { isWritable: true }), u]), owner, "moneysauce")).toThrow(GuardError);
  });

});
