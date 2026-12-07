// The allowlist guard. A Passport edit transaction may contain only:
//   - Compute Budget: set unit limit / set unit price (capped)
//   - AllDomains: Create and Update of this name's own record accounts, with the exact account layout
// Anything else (System transfers, token programs, lookup tables, other signers) is refused.
// Runs on the server before simulation and again in the browser before the wallet is asked to sign.
import { Buffer } from "buffer";
import { PublicKey, VersionedMessage, VersionedTransaction } from "@solana/web3.js";
import {
  ANS_PROGRAM,
  COMPUTE_BUDGET_PROGRAM,
  CREATE_DISCRIMINATOR,
  MAX_COMPUTE_UNIT_LIMIT,
  MAX_COMPUTE_UNIT_PRICE,
  MAX_RECORD_SPACE,
  SYSTEM_PROGRAM,
  UPDATE_DISCRIMINATOR,
  recordAccount,
} from "./ans";
import { EDITABLE_RECORDS, type EditableRecord } from "./records";

export class GuardError extends Error {
  name = "GuardError";
}

export interface GuardedWrite {
  record: EditableRecord;
  create: boolean;
  space?: number;
  value: string;
}

export interface GuardReport {
  writes: GuardedWrite[];
  computeUnitLimit?: number;
  computeUnitPrice?: number;
}

function fail(msg: string): never {
  throw new GuardError(msg);
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function u64(data: Uint8Array, off: number): bigint {
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(off, true);
}

function decodeValue(bytes: Uint8Array): string {
  let end = bytes.indexOf(0);
  if (end < 0) end = bytes.length;
  if (bytes.subarray(end).some((b) => b !== 0)) fail("Record value has bytes after its end.");
  return new TextDecoder().decode(bytes.subarray(0, end));
}

export function guardPassportEdit(input: VersionedTransaction | VersionedMessage, owner: PublicKey | string, label: string): GuardReport {
  const message = "message" in input ? input.message : input;
  const ownerKey = typeof owner === "string" ? new PublicKey(owner) : owner;
  const keys = message.staticAccountKeys;

  if (message.addressTableLookups.length > 0) fail("Address lookup tables aren't allowed.");
  if (message.header.numRequiredSignatures !== 1) fail("Only your wallet may sign.");
  if (!keys[0]?.equals(ownerKey)) fail("The fee payer must be the owner wallet.");

  const parent = recordAccount(label, "Pic").parent;
  const byAccount = new Map<string, { record: EditableRecord; hashed: Buffer }>();
  for (const record of EDITABLE_RECORDS) {
    const r = recordAccount(label, record);
    byAccount.set(r.pubkey.toBase58(), { record, hashed: r.hashed });
  }

  // Which keys may be writable: the owner and this name's record accounts. Nothing else.
  keys.forEach((k, i) => {
    if (message.isAccountWritable(i) && !k.equals(ownerKey) && !byAccount.has(k.toBase58())) {
      fail(`Unexpected writable account ${k.toBase58()}.`);
    }
  });

  const report: GuardReport = { writes: [] };
  const created = new Set<EditableRecord>();
  const updated = new Set<EditableRecord>();
  const at = (idx: number) => keys[idx] ?? fail("Bad account index.");

  for (const ix of message.compiledInstructions) {
    const program = at(ix.programIdIndex);
    const data = Buffer.from(ix.data);
    const accts = ix.accountKeyIndexes.map(at);

    if (program.equals(COMPUTE_BUDGET_PROGRAM)) {
      if (accts.length) fail("Compute budget instructions take no accounts.");
      if (data[0] === 2 && data.length === 5) {
        if (report.computeUnitLimit !== undefined) fail("Duplicate compute limit.");
        report.computeUnitLimit = data.readUInt32LE(1);
        if (report.computeUnitLimit > MAX_COMPUTE_UNIT_LIMIT) fail("Compute limit too high.");
      } else if (data[0] === 3 && data.length === 9) {
        if (report.computeUnitPrice !== undefined) fail("Duplicate compute price.");
        const price = u64(data, 1);
        if (price > BigInt(MAX_COMPUTE_UNIT_PRICE)) fail("Priority fee too high.");
        report.computeUnitPrice = Number(price);
      } else {
        fail("Only compute limit and price are allowed.");
      }
      continue;
    }

    if (!program.equals(ANS_PROGRAM)) fail(`Program ${program.toBase58()} isn't allowed. Only AllDomains records and compute budget are.`);

    const disc = Uint8Array.from(data.subarray(0, 8));
    if (same(disc, CREATE_DISCRIMINATOR)) {
      if (data.length !== 57) fail("Bad record create data.");
      if (accts.length !== 7) fail("Bad record create accounts.");
      const [payer, recOwner, rec, sys1, par, parOwner, sys2] = accts;
      const [payerI, recOwnerI, , sys1I, parI, parOwnerI, sys2I] = ix.accountKeyIndexes;
      for (const i of [payerI, recOwnerI, parOwnerI]) if (!message.isAccountSigner(i)) fail("Create needs your wallet's signature on every owner account.");
      // Read-only program and parent accounts, as in AllDomains' own mainnet transactions.
      for (const i of [sys1I, parI, sys2I]) if (message.isAccountWritable(i)) fail("Create marks a read-only account as writable.");
      const target = byAccount.get(rec.toBase58()) ?? fail("Create targets an account that isn't one of this name's records.");
      if (!payer.equals(ownerKey) || !recOwner.equals(ownerKey) || !parOwner.equals(ownerKey)) fail("Create must be paid and owned by your wallet.");
      if (!sys1.equals(SYSTEM_PROGRAM) || !sys2.equals(SYSTEM_PROGRAM) || !par.equals(parent)) fail("Bad record create accounts.");
      if (data.readUInt32LE(8) !== 32 || !same(data.subarray(12, 44), target.hashed)) fail("Create name hash doesn't match the record.");
      const space = data.readUInt32LE(44);
      if (space < 1 || space > MAX_RECORD_SPACE) fail("Record space out of range.");
      if (data.readUInt8(48) !== 1 || u64(data, 49) !== BigInt(0)) fail("Unexpected create flags.");
      if (created.has(target.record) || updated.has(target.record)) fail("Record created twice or after an update.");
      created.add(target.record);
      report.writes.push({ record: target.record, create: true, space, value: "" });
      continue;
    }

    if (same(disc, UPDATE_DISCRIMINATOR)) {
      if (accts.length !== 4) fail("Bad record update accounts.");
      const [signer, rec, sys, par] = accts;
      const [signerI, , sysI, parI] = ix.accountKeyIndexes;
      if (!message.isAccountSigner(signerI)) fail("Update needs your wallet's signature.");
      for (const i of [sysI, parI]) if (message.isAccountWritable(i)) fail("Update marks a read-only account as writable.");
      const target = byAccount.get(rec.toBase58()) ?? fail("Update targets an account that isn't one of this name's records.");
      if (!signer.equals(ownerKey) || !sys.equals(SYSTEM_PROGRAM) || !par.equals(parent)) fail("Bad record update accounts.");
      if (data.length < 52 || data.readUInt32LE(8) !== 32 || !same(data.subarray(12, 44), target.hashed)) fail("Update name hash doesn't match the record.");
      if (data.readUInt32LE(44) !== 0) fail("Updates must rewrite the whole record.");
      const len = data.readUInt32LE(48);
      if (len > MAX_RECORD_SPACE || data.length !== 52 + len) fail("Bad update length.");
      if (updated.has(target.record)) fail("Record updated twice.");
      updated.add(target.record);
      const value = decodeValue(data.subarray(52));
      const prior = report.writes.find((w) => w.record === target.record && w.create);
      if (prior) prior.value = value;
      else report.writes.push({ record: target.record, create: false, value });
      continue;
    }

    fail("Only AllDomains record create and update are allowed.");
  }

  for (const r of created) if (!updated.has(r)) fail("Every created record must be written.");
  if (!report.writes.length) fail("Nothing to change.");
  return report;
}

/** Programs a simulation may touch (System only via AllDomains' own account creation). */
export const SIMULATION_PROGRAMS = new Set([ANS_PROGRAM.toBase58(), COMPUTE_BUDGET_PROGRAM.toBase58(), SYSTEM_PROGRAM.toBase58()]);

/** Refuses simulation logs that invoke any program outside the allowlist, or System at the top level. */
export function guardSimulationLogs(logs: string[]): void {
  for (const line of logs) {
    const m = /^Program (\w+) invoke \[(\d+)\]/.exec(line);
    if (!m) continue;
    if (!SIMULATION_PROGRAMS.has(m[1])) fail(`Simulation touched program ${m[1]}, which isn't allowed.`);
    if (m[1] === SYSTEM_PROGRAM.toBase58() && m[2] === "1") fail("Direct System program calls aren't allowed.");
  }
}
