// Finds plain SPL token transfers of a mint (only Token / ATA / Compute Budget / Memo programs involved).
import fs from "node:fs";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const [label, mint, want = "10"] = process.argv.slice(2);
const PLAIN = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", "ComputeBudget111111111111111111111111111111", "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "11111111111111111111111111111111"]);
async function rpc(method, params) {
  for (let i = 0; i < 8; i++) {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 2500 * (i + 1))); continue; }
    const j = await r.json();
    if (j.error) throw new Error(JSON.stringify(j.error));
    return j.result;
  }
  throw new Error("rate limited");
}
fs.mkdirSync(`test/fixtures/candidates/${label}`, { recursive: true });
let got = 0, before, scanned = 0;
while (got < Number(want) && scanned < 400) {
  const sigs = await rpc("getSignaturesForAddress", [mint, { limit: 1000, before }]);
  if (!sigs.length) break;
  before = sigs[sigs.length - 1].signature;
  for (let i = 0; i < sigs.length && got < Number(want) && scanned < 400; i += 5) {
    const s = sigs[i];
    if (s.err) continue;
    const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }]).catch(() => null);
    scanned++;
    await new Promise((r) => setTimeout(r, 200));
    if (!tx) continue;
    const ids = [...tx.transaction.message.instructions.map((x) => x.programId), ...(tx.meta.innerInstructions || []).flatMap((g) => g.instructions.map((x) => x.programId))];
    const isTransfer = (tx.meta.logMessages || []).some((l) => /Instruction: Transfer/.test(l));
    if (ids.every((id) => PLAIN.has(id)) && isTransfer) {
      fs.writeFileSync(`test/fixtures/candidates/${label}/${s.signature}.json`, JSON.stringify(tx));
      got++;
    }
  }
}
console.log(label, "saved", got, "scanned", scanned);
