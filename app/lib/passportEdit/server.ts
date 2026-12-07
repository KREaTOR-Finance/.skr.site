// Server side of Passport editing: reads, builds and simulates. It never signs and never holds keys.
// The Helius key stays in serverRpc; nothing here returns it.
import { Buffer } from "buffer";
import { PublicKey, TransactionMessage, VersionedTransaction, type Connection } from "@solana/web3.js";
import { resolveSkrDomain as resolveOfficial } from "@solana-mobile/skr-domain";
import { normalizeSkrDomain } from "../resolver";
import { withConnection, withKitRpc } from "../serverRpc";
import { ANS_PROGRAM, NAME_HEADER_BYTES, computeBudgetIxs, recordAccount, recordInstructions, type ExistingRecord, type RecordChange } from "./ans";
import { GuardError, guardPassportEdit, guardSimulationLogs } from "./guard";
import { checkEditOwner } from "./owner";
import { EDITABLE_RECORDS, RECORD_LABEL, RECORD_SPACE, decodeRecordValue, isEditableRecord, normalizeRecordInput, type EditableRecord } from "./records";

export class EditError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const WRAPPED = /wrapped as an NFT|NFT-wrapped/i;

/** Fresh (uncached) owner read through the official @solana-mobile/skr-domain package. */
export async function freshOwner(label: string): Promise<{ owner?: string; wrapped: boolean; expiresAtMs: number }> {
  return withKitRpc(async (rpc) => {
    try {
      const r = await resolveOfficial(rpc, label);
      if (!r) return { wrapped: false, expiresAtMs: 0 };
      return { owner: r.owner, wrapped: false, expiresAtMs: r.expiresAt ? Number(r.expiresAt) * 1000 : 0 };
    } catch (e) {
      if (e instanceof Error && WRAPPED.test(e.message)) return { wrapped: true, expiresAtMs: 0 };
      throw e;
    }
  });
}

export interface CurrentRecord extends ExistingRecord {
  value?: string;
}

export async function readRecords(connection: Connection, label: string, records: readonly EditableRecord[] = EDITABLE_RECORDS) {
  const keys = records.map((r) => recordAccount(label, r).pubkey);
  const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
  const out: Partial<Record<EditableRecord, CurrentRecord>> = {};
  records.forEach((r, i) => {
    const info = infos[i];
    if (!info) {
      out[r] = { exists: false, space: 0 };
      return;
    }
    if (!info.owner.equals(ANS_PROGRAM) || info.data.length < NAME_HEADER_BYTES) {
      throw new EditError(`The ${RECORD_LABEL[r]} record account isn't an AllDomains record.`, 409);
    }
    const data = Uint8Array.from(info.data).subarray(NAME_HEADER_BYTES);
    out[r] = { exists: true, space: data.length, value: decodeRecordValue(data) };
  });
  return out;
}

export interface PrepareInput {
  name: string;
  wallet: string;
  changes: { record: string; value: string }[];
}

export interface PreparedWrite {
  record: EditableRecord;
  label: string;
  from?: string;
  to: string;
  create: boolean;
}

export interface PrepareResult {
  domain: string;
  transaction: string; // base64, unsigned
  writes: PreparedWrite[];
  rentLamports: number;
  feeLamports: number;
  totalLamports: number;
  walletLamports: number;
  computeUnits: number;
  lastValidBlockHeight: number;
  /** Slot the dry run was read at. Passed to the wallet as minContextSlot so it never signs against an older view. */
  contextSlot: number;
}

export async function preparePassportEdit(input: PrepareInput): Promise<PrepareResult> {
  const normalized = normalizeSkrDomain(String(input.name ?? ""));
  if (!normalized) throw new EditError("That isn't a valid .skr name.");
  const { label, domain } = normalized;
  const wallet = String(input.wallet ?? "").trim();

  // 1) Owner check against a fresh on-chain read.
  const lookup = await freshOwner(label);
  const owner = checkEditOwner({ domain, wallet, owner: lookup.owner, wrapped: lookup.wrapped, expiresAtMs: lookup.expiresAtMs });
  if (!owner.ok) throw new EditError(owner.message, owner.reason === "not-owner" ? 403 : 409);
  const ownerKey = new PublicKey(wallet);

  // 2) Validate what changes.
  if (!Array.isArray(input.changes) || !input.changes.length) throw new EditError("Nothing to change.");
  if (input.changes.length > EDITABLE_RECORDS.length) throw new EditError("Too many changes.");
  const seen = new Set<string>();
  const wanted: RecordChange[] = [];
  for (const c of input.changes) {
    if (!isEditableRecord(c?.record)) throw new EditError("That record can't be edited here.");
    if (seen.has(c.record)) throw new EditError(`${c.record} appears twice.`);
    seen.add(c.record);
    const checked = normalizeRecordInput(c.record, String(c.value ?? ""));
    if (!checked.ok) throw new EditError(`${RECORD_LABEL[c.record]}: ${checked.error}`);
    wanted.push({ record: c.record, value: checked.value });
  }

  return withConnection(async (connection) => {
    const current = await readRecords(connection, label, wanted.map((w) => w.record));
    const changes = wanted.filter((w) => (current[w.record]?.value ?? "") !== w.value);
    if (!changes.length) throw new EditError("Those records already have these values.");
    for (const c of changes) {
      const cur = current[c.record];
      if (cur?.exists && Buffer.byteLength(c.value, "utf8") > cur.space) {
        throw new EditError(`${RECORD_LABEL[c.record]} already exists with room for ${cur.space} characters, and the new value is longer. Use a shorter value.`);
      }
    }

    const { instructions, creates } = recordInstructions(ownerKey, label, changes, current, (r) => RECORD_SPACE[r]);
    const contextSlot = await connection.getSlot("confirmed");
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
    const build = (units: number) =>
      new VersionedTransaction(
        new TransactionMessage({ payerKey: ownerKey, recentBlockhash: blockhash, instructions: [...computeBudgetIxs(units), ...instructions] }).compileToV0Message(),
      );

    // 3) Simulate (no signature needed, nothing is sent), then size the compute limit from the result.
    const createdKeys = creates.map((r) => recordAccount(label, r).pubkey.toBase58());
    const simulate = async (tx: VersionedTransaction) => {
      guardPassportEdit(tx, ownerKey, label);
      const sim = await connection.simulateTransaction(tx, {
        sigVerify: false,
        replaceRecentBlockhash: false,
        commitment: "confirmed",
        accounts: { encoding: "base64", addresses: [wallet, ...createdKeys] },
      });
      const v = sim.value;
      guardSimulationLogs(v.logs ?? []);
      if (v.err) {
        const logs = (v.logs ?? []).join("\n");
        if (/insufficient lamports|insufficient funds/i.test(logs) || JSON.stringify(v.err).includes("InsufficientFunds")) {
          throw new EditError("This wallet doesn't have enough SOL to cover the record deposit and network fee.", 409);
        }
        throw new EditError(`Solana rejected this edit in a dry run, so nothing was sent. (${JSON.stringify(v.err).slice(0, 120)})`, 409);
      }
      return v;
    };

    const first = await simulate(build(200_000));
    const units = Math.ceil((first.unitsConsumed ?? 100_000) * 1.25) + 2_000;
    const tx = build(units);
    const sim = await simulate(tx);

    const walletBefore = await connection.getBalance(ownerKey, "confirmed");
    const accounts = sim.accounts ?? [];
    const rentLamports = createdKeys.reduce((sum, _k, i) => sum + Number(accounts[i + 1]?.lamports ?? 0), 0);
    const walletAfter = Number(accounts[0]?.lamports ?? walletBefore);
    const fee = (await connection.getFeeForMessage(tx.message, "confirmed")).value ?? 0;
    // The only lamports leaving the wallet may be the record deposits (and the network fee).
    const outflow = walletBefore - walletAfter;
    if (outflow > rentLamports + fee) throw new EditError("The dry run moved more SOL than the record deposits and fee, so it was refused.", 409);

    const report = guardPassportEdit(tx, ownerKey, label);
    const writes: PreparedWrite[] = report.writes.map((w) => ({
      record: w.record,
      label: RECORD_LABEL[w.record],
      from: current[w.record]?.value,
      to: w.value,
      create: w.create,
    }));
    return {
      domain,
      transaction: Buffer.from(tx.serialize()).toString("base64"),
      writes,
      rentLamports,
      feeLamports: fee,
      totalLamports: rentLamports + fee,
      walletLamports: walletBefore,
      computeUnits: units,
      lastValidBlockHeight,
      contextSlot,
    };
  });
}

/** Fallback for wallets without sign-and-send: re-check the signed transaction, then relay it. */
export async function relaySignedEdit(input: { name: string; wallet: string; transaction: string }): Promise<string> {
  const normalized = normalizeSkrDomain(String(input.name ?? ""));
  if (!normalized) throw new EditError("That isn't a valid .skr name.");
  const wallet = String(input.wallet ?? "");
  const lookup = await freshOwner(normalized.label);
  const owner = checkEditOwner({ domain: normalized.domain, wallet, owner: lookup.owner, wrapped: lookup.wrapped, expiresAtMs: lookup.expiresAtMs });
  if (!owner.ok) throw new EditError(owner.message, 403);
  let tx: VersionedTransaction;
  try {
    tx = VersionedTransaction.deserialize(Buffer.from(String(input.transaction ?? ""), "base64"));
  } catch {
    throw new EditError("That isn't a valid transaction.");
  }
  guardPassportEdit(tx, wallet, normalized.label);
  if (!tx.signatures[0] || tx.signatures[0].every((b) => b === 0)) throw new EditError("The transaction isn't signed.");
  return withConnection((connection) => connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 }));
}

export { GuardError };
