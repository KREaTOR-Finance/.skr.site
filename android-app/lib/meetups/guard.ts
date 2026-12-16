// Shared with the website (skr-v1/app/lib/meetups/guard.ts). Keep the two copies identical.
// Host a meetup: the signing guards. Separate from the Passport-edit guard, which is unchanged.
// A meetup transaction may contain only:
//   - Compute Budget: set unit limit / set unit price (capped)
//   - exactly one SAS CreateAttestation on the expected SKR.site schema, for a record about the signer
// Two signers exactly: the person's own wallet as fee payer (and rent payer), then SKR.site's issuer key,
// which only approves and must never be writable, so it can't pay or move anything.
// Runs on the server before co-signing and again in the browser or app before the wallet is asked.
// Shared: the app keeps an identical copy in lib/meetups/guard.ts.
import { Buffer } from "buffer";
import { PublicKey, VersionedMessage, VersionedTransaction } from "@solana/web3.js";
import {
  SAS_PROGRAM,
  attestationPda,
  decodeCheckin,
  decodeEvent,
  decodeRegistration,
  parseCreateAttestationData,
  type CheckinRecord,
  type EventRecord,
  type RecordKind,
  type RegistrationRecord,
} from "./schema";

export const COMPUTE_BUDGET_PROGRAM = new PublicKey("ComputeBudget111111111111111111111111111111");
export const SYSTEM_PROGRAM = new PublicKey("11111111111111111111111111111111");
export const MAX_COMPUTE_UNIT_LIMIT = 100_000;
export const MAX_COMPUTE_UNIT_PRICE = 2_000_000; // micro-lamports per unit

export class MeetupGuardError extends Error {
  name = "MeetupGuardError";
}
function fail(msg: string): never {
  throw new MeetupGuardError(msg);
}

export interface MeetupGuardInput {
  kind: RecordKind;
  /** The person's own wallet: fee payer, rent payer and the record's subject. */
  payer: PublicKey | string;
  issuer: PublicKey | string;
  credential: PublicKey | string;
  schema: PublicKey | string;
}

export type GuardedRecord =
  | { kind: "event"; record: EventRecord }
  | { kind: "registration"; record: RegistrationRecord }
  | { kind: "checkin"; record: CheckinRecord };

export interface MeetupGuardReport {
  attestation: string;
  nonce: string;
  computeUnitLimit?: number;
  computeUnitPrice?: number;
  record: GuardedRecord;
}

const key = (k: PublicKey | string) => (typeof k === "string" ? new PublicKey(k) : k);

export function guardMeetupTx(input: VersionedTransaction | VersionedMessage, expect: MeetupGuardInput): MeetupGuardReport {
  const message = "message" in input ? input.message : input;
  const payer = key(expect.payer);
  const issuer = key(expect.issuer);
  const credential = key(expect.credential);
  const schema = key(expect.schema);
  const keys = message.staticAccountKeys;

  if (message.addressTableLookups.length > 0) fail("Address lookup tables aren't allowed.");
  if (message.header.numRequiredSignatures !== 2) fail("Exactly two signers are allowed: your wallet and SKR.site's issuer.");
  if (!keys[0]?.equals(payer)) fail("The fee payer must be your wallet.");
  if (!keys[1]?.equals(issuer)) fail("The second signer must be SKR.site's issuer key.");
  if (message.header.numReadonlySignedAccounts !== 1) fail("The issuer key must be read-only.");
  if (payer.equals(issuer)) fail("Your wallet can't be the issuer.");

  const report: Partial<MeetupGuardReport> = {};
  let sas = 0;
  const at = (i: number) => keys[i] ?? fail("Bad account index.");

  for (const ix of message.compiledInstructions) {
    const program = at(ix.programIdIndex);
    const data = Buffer.from(ix.data);
    if (program.equals(COMPUTE_BUDGET_PROGRAM)) {
      if (ix.accountKeyIndexes.length) fail("Compute budget instructions take no accounts.");
      if (data[0] === 2 && data.length === 5) {
        if (report.computeUnitLimit !== undefined) fail("Duplicate compute limit.");
        report.computeUnitLimit = data.readUInt32LE(1);
        if (report.computeUnitLimit > MAX_COMPUTE_UNIT_LIMIT) fail("Compute limit too high.");
      } else if (data[0] === 3 && data.length === 9) {
        if (report.computeUnitPrice !== undefined) fail("Duplicate compute price.");
        const price = data.readBigUInt64LE(1);
        if (Number(price) > MAX_COMPUTE_UNIT_PRICE) fail("Priority fee too high.");
        report.computeUnitPrice = Number(price);
      } else fail("Only compute limit and price are allowed.");
      continue;
    }
    if (!program.equals(SAS_PROGRAM)) fail(`Program ${program.toBase58()} isn't allowed. Only the Solana Attestation Service and compute budget are.`);
    if (++sas > 1) fail("Only one record can be written per transaction.");

    const parsed = (() => {
      try {
        return parseCreateAttestationData(data);
      } catch {
        return fail("Only SAS create-attestation is allowed.");
      }
    })();
    if (parsed.expiry !== 0) fail("Records must not carry an expiry.");
    if (ix.accountKeyIndexes.length !== 6) fail("Bad create-attestation accounts.");
    const [payerI, authI, credI, schemaI, attI, sysI] = ix.accountKeyIndexes;
    const [p, a, c, s, att, sys] = ix.accountKeyIndexes.map(at);
    if (!p.equals(payer) || !message.isAccountSigner(payerI) || !message.isAccountWritable(payerI)) fail("The record must be paid by your wallet.");
    if (!a.equals(issuer) || !message.isAccountSigner(authI)) fail("The record must be approved by SKR.site's issuer key.");
    if (message.isAccountWritable(authI)) fail("The issuer key must not be writable.");
    if (!c.equals(credential) || message.isAccountWritable(credI)) fail("Wrong credential.");
    if (!s.equals(schema) || message.isAccountWritable(schemaI)) fail("Wrong record type.");
    if (!sys.equals(SYSTEM_PROGRAM) || message.isAccountWritable(sysI)) fail("Bad system program account.");
    const expected = attestationPda(credential, schema, parsed.nonce);
    if (!att.equals(expected) || !message.isAccountWritable(attI)) fail("The record address doesn't match.");

    let record: GuardedRecord;
    try {
      if (expect.kind === "event") record = { kind: "event", record: decodeEvent(parsed.data) };
      else if (expect.kind === "registration") record = { kind: "registration", record: decodeRegistration(parsed.data) };
      else record = { kind: "checkin", record: decodeCheckin(parsed.data) };
    } catch {
      return fail("The record data doesn't match its type.");
    }
    const subject = record.kind === "event" ? record.record.host : record.record.guest;
    if (subject !== payer.toBase58()) fail("The record must be about your own wallet.");
    report.attestation = expected.toBase58();
    report.nonce = parsed.nonce.toBase58();
    report.record = record;
  }

  if (!sas || !report.record) fail("There's no record to write.");
  // Only your wallet (paying) and the new record may change.
  keys.forEach((k, i) => {
    if (message.isAccountWritable(i) && !k.equals(payer) && k.toBase58() !== report.attestation) fail(`Unexpected writable account ${k.toBase58()}.`);
  });
  return report as MeetupGuardReport;
}

/** Programs a simulation may touch: SAS, plus System only when SAS calls it to create the record. */
export const MEETUP_SIMULATION_PROGRAMS = new Set([SAS_PROGRAM.toBase58(), COMPUTE_BUDGET_PROGRAM.toBase58(), SYSTEM_PROGRAM.toBase58()]);

export function guardMeetupSimulationLogs(logs: string[]): void {
  for (const line of logs) {
    const m = /^Program (\w+) invoke \[(\d+)\]/.exec(line);
    if (!m) continue;
    if (!MEETUP_SIMULATION_PROGRAMS.has(m[1])) fail(`Simulation touched program ${m[1]}, which isn't allowed.`);
    if (m[1] === SYSTEM_PROGRAM.toBase58() && m[2] === "1") fail("Direct System program calls aren't allowed.");
  }
}

/** The only message SKR.site ever asks a wallet to sign for meetups: proving you host an event, to open its door. */
export function doorMessage(event: string, label: string, slug: string, issuedAtSec: number): string {
  return `SKR.site meetup door\nEvent: ${label}.skr/${slug}\nRecord: ${event}\nTime: ${issuedAtSec}\nThis signature only opens your event's door. It can't move funds.`;
}
export function parseDoorMessage(text: string): { label: string; slug: string; event: string; issuedAtSec: number } | null {
  const m = /^SKR\.site meetup door\nEvent: ([a-z0-9-]{1,63})\.skr\/([a-z0-9-]{3,40})\nRecord: ([1-9A-HJ-NP-Za-km-z]{32,44})\nTime: (\d{9,11})\nThis signature only opens your event's door\. It can't move funds\.$/.exec(text);
  return m ? { label: m[1], slug: m[2], event: m[3], issuedAtSec: Number(m[4]) } : null;
}
