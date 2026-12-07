// AllDomains (ANS) record writes for .skr names, matched byte for byte to mainnet transactions
// made by the AllDomains app (see tests/passport-edit.test.ts for the reference transaction).
// No network access here. Shared by the browser and the server.
import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha256";
import { ComputeBudgetProgram, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import type { EditableRecord } from "./records";

export const ANS_PROGRAM = new PublicKey("ALTNSZ46uaAUU7XUV6awvdorLGqAsPwa9shm7h4uP2FK");
/** The .skr TLD name account (parent of every name.skr). Same value as SKR_PARENT in @solana-mobile/skr-domain. */
export const SKR_PARENT = new PublicKey("F3A8kuikEiu6k2399oSJ1PWfcJYDHqpwoQ2e8psSDNuF");
export const COMPUTE_BUDGET_PROGRAM = ComputeBudgetProgram.programId;
export const SYSTEM_PROGRAM = SystemProgram.programId;

export const CREATE_DISCRIMINATOR = Buffer.from("181ec828051c0777", "hex");
export const UPDATE_DISCRIMINATOR = Buffer.from("dbc858b09e3ffd7f", "hex");
export const NAME_HEADER_BYTES = 200;
export const MAX_RECORD_SPACE = 256;

const HASH_PREFIX = "ALT Name Service";
const ZERO32 = Buffer.alloc(32);

export function hashedName(name: string): Buffer {
  return Buffer.from(sha256(Buffer.from(HASH_PREFIX + name, "utf8")));
}

export function nameAccount(hashed: Buffer, parent: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([hashed, ZERO32, parent.toBuffer()], ANS_PROGRAM)[0];
}

/** name.skr account. Label must already be normalized (lowercase, no .skr). */
export function skrNameAccount(label: string): PublicKey {
  return nameAccount(hashedName(label), SKR_PARENT);
}

/** Record account for name.skr, e.g. Twitter.name.skr (same as tldparser getDomainKey(`Twitter.${domain}`, true)). */
export function recordAccount(label: string, record: EditableRecord): { pubkey: PublicKey; hashed: Buffer; parent: PublicKey } {
  const parent = skrNameAccount(label);
  const hashed = hashedName(`\x01${record}`);
  return { pubkey: nameAccount(hashed, parent), hashed, parent };
}

export function encodeCreateData(hashed: Uint8Array, space: number): Buffer {
  if (hashed.length !== 32) throw new Error("hashed name must be 32 bytes");
  if (!Number.isInteger(space) || space < 1 || space > MAX_RECORD_SPACE) throw new Error("bad record space");
  const out = Buffer.alloc(57);
  CREATE_DISCRIMINATOR.copy(out, 0);
  out.writeUInt32LE(32, 8);
  Buffer.from(hashed).copy(out, 12);
  out.writeUInt32LE(space, 44);
  out.writeUInt8(1, 48);
  // bytes 49..57 stay zero (u64 0), as in the AllDomains app's transactions
  return out;
}

export function encodeUpdateData(hashed: Uint8Array, value: Uint8Array, offset = 0): Buffer {
  if (hashed.length !== 32) throw new Error("hashed name must be 32 bytes");
  const out = Buffer.alloc(52 + value.length);
  UPDATE_DISCRIMINATOR.copy(out, 0);
  out.writeUInt32LE(32, 8);
  Buffer.from(hashed).copy(out, 12);
  out.writeUInt32LE(offset, 44);
  out.writeUInt32LE(value.length, 48);
  Buffer.from(value).copy(out, 52);
  return out;
}

/** The value written over the whole data area, zero padded so a shorter value leaves no old bytes behind. */
export function paddedValue(value: string, space: number): Buffer {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.length > space) throw new Error(`value is ${bytes.length} bytes but the record holds ${space}`);
  const out = Buffer.alloc(space);
  bytes.copy(out, 0);
  return out;
}

export function createRecordIx(owner: PublicKey, label: string, record: EditableRecord, space: number): TransactionInstruction {
  const { pubkey, hashed, parent } = recordAccount(label, record);
  return new TransactionInstruction({
    programId: ANS_PROGRAM,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true }, // payer
      { pubkey: owner, isSigner: true, isWritable: true }, // record owner
      { pubkey, isSigner: false, isWritable: true }, // record account
      { pubkey: SYSTEM_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: parent, isSigner: false, isWritable: false }, // name.skr
      { pubkey: owner, isSigner: true, isWritable: true }, // name.skr owner
      { pubkey: SYSTEM_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: encodeCreateData(hashed, space),
  });
}

export function updateRecordIx(owner: PublicKey, label: string, record: EditableRecord, value: string, space: number): TransactionInstruction {
  const { pubkey, hashed, parent } = recordAccount(label, record);
  return new TransactionInstruction({
    programId: ANS_PROGRAM,
    keys: [
      { pubkey: owner, isSigner: true, isWritable: true }, // name.skr owner
      { pubkey, isSigner: false, isWritable: true },
      { pubkey: SYSTEM_PROGRAM, isSigner: false, isWritable: false },
      { pubkey: parent, isSigner: false, isWritable: false },
    ],
    data: encodeUpdateData(hashed, paddedValue(value, space)),
  });
}

export interface RecordChange {
  record: EditableRecord;
  value: string; // "" clears
}

export interface ExistingRecord {
  exists: boolean;
  /** Data bytes after the 200-byte header. */
  space: number;
}

export const COMPUTE_UNIT_PRICE_MICROLAMPORTS = 20_000;
export const MAX_COMPUTE_UNIT_LIMIT = 400_000;
export const MAX_COMPUTE_UNIT_PRICE = 200_000;

export function recordInstructions(
  owner: PublicKey,
  label: string,
  changes: RecordChange[],
  existing: Partial<Record<EditableRecord, ExistingRecord>>,
  spaceFor: (record: EditableRecord) => number,
): { instructions: TransactionInstruction[]; creates: EditableRecord[] } {
  const instructions: TransactionInstruction[] = [];
  const creates: EditableRecord[] = [];
  for (const change of changes) {
    const prior = existing[change.record];
    let space: number;
    if (prior?.exists) {
      space = prior.space;
    } else {
      if (!change.value) continue; // clearing a record that doesn't exist: nothing to do
      space = spaceFor(change.record);
      instructions.push(createRecordIx(owner, label, change.record, space));
      creates.push(change.record);
    }
    if (Buffer.byteLength(change.value, "utf8") > space) {
      throw new Error(`${change.record} is longer than the ${space} bytes this record holds.`);
    }
    instructions.push(updateRecordIx(owner, label, change.record, change.value, space));
  }
  return { instructions, creates };
}

export function computeBudgetIxs(units: number, microLamports = COMPUTE_UNIT_PRICE_MICROLAMPORTS): TransactionInstruction[] {
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: Math.min(MAX_COMPUTE_UNIT_LIMIT, Math.max(1_000, Math.ceil(units))) }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: Math.min(MAX_COMPUTE_UNIT_PRICE, microLamports) }),
  ];
}
