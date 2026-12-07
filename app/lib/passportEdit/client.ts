// Browser side of Passport editing, kept free of React so it can be unit tested.
// The server builds and dry-runs the transaction; this re-checks the exact bytes with the same guard
// before any wallet is asked to sign. Nothing here signs or holds keys.
import { Buffer } from "buffer";
import { VersionedTransaction } from "@solana/web3.js";
import { guardPassportEdit } from "./guard";
import { EDITABLE_RECORDS, normalizeRecordInput, type EditableRecord } from "./records";

export type RecordValues = Partial<Record<EditableRecord, string>>;

export interface PreparedWrite {
  record: EditableRecord;
  label: string;
  from?: string;
  to: string;
  create: boolean;
}

export interface PrepareResult {
  domain: string;
  transaction: string;
  writes: PreparedWrite[];
  rentLamports: number;
  feeLamports: number;
  totalLamports: number;
  walletLamports: number;
  computeUnits: number;
  lastValidBlockHeight: number;
  contextSlot?: number;
}

/** Records whose value differs from what's on chain now. An empty value clears the record. */
export function diffChanges(current: RecordValues, values: RecordValues): { record: EditableRecord; value: string }[] {
  return EDITABLE_RECORDS.filter((r) => (values[r] ?? "").trim() !== (current[r] ?? "").trim()).map((r) => ({ record: r, value: (values[r] ?? "").trim() }));
}

/** Field error for a changed value, or null. Unchanged fields are never flagged. */
export function fieldError(record: EditableRecord, current: RecordValues, values: RecordValues): string | null {
  const v = values[record] ?? "";
  if (v.trim() === (current[record] ?? "").trim()) return null;
  const c = normalizeRecordInput(record, v);
  return c.ok ? null : c.error;
}

/** "moneysauce.skr" or "moneysauce" -> "moneysauce". */
export function labelOf(name: string): string {
  return String(name || "").trim().toLowerCase().replace(/\.skr$/, "");
}

export class EditCheckError extends Error {
  name = "EditCheckError";
}

/**
 * Re-check the prepared transaction in the browser: it must pass the same allowlist guard the server and
 * app use, and its writes must match the summary shown to the user exactly. Returns the transaction to sign.
 */
export function checkPrepared(p: PrepareResult, owner: string, name: string): VersionedTransaction {
  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(p.transaction, "base64"));
  } catch {
    throw new EditCheckError("The prepared transaction couldn't be read, so it was refused. Nothing was signed.");
  }
  const report = guardPassportEdit(tx, owner, labelOf(name));
  const same =
    report.writes.length === p.writes.length &&
    report.writes.every((w) => p.writes.some((x) => x.record === w.record && x.to === w.value && x.create === w.create));
  if (!same) throw new EditCheckError("The transaction didn't match the summary, so it was refused. Nothing was signed.");
  if (p.totalLamports !== p.rentLamports + p.feeLamports) throw new EditCheckError("The cost summary didn't add up, so it was refused. Nothing was signed.");
  return tx;
}

export function sol(lamports: number, digits = 9): string {
  const v = Number(lamports || 0) / 1e9;
  return v.toFixed(digits).replace(/\.?0+$/, "") || "0";
}

/** Plain-language wallet errors. Never includes raw stack traces. */
export function walletMessage(e: unknown): string {
  const m = String((e as Error)?.message ?? e ?? "");
  if (/reject|declin|cancel|denied/i.test(m)) return "You cancelled in your wallet. Nothing was signed.";
  if (/blockhash|expired/i.test(m)) return "That took too long and the transaction expired. Go back and review again. Nothing was signed.";
  if (/not found|no wallet|unavailable/i.test(m)) return "No wallet answered. On a Seeker, open skr.site in Chrome and choose Seed Vault. On a computer, install a Solana wallet extension.";
  return m ? `Your wallet couldn't finish: ${m.slice(0, 140)}` : "Your wallet couldn't finish. Nothing was signed.";
}
