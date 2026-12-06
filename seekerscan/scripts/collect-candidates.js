// Collects real public mainnet transactions (via the free public Solana RPC) for the test set.
// Usage: node scripts/collect-candidates.js <label> <address> [limit] [onlyFailed]
import fs from "node:fs";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const [label, address, limit = "25", onlyFailed] = process.argv.slice(2);
async function rpc(method, params) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 2000 * (i + 1))); continue; }
    const j = await r.json();
    if (j.error) throw new Error(JSON.stringify(j.error));
    return j.result;
  }
  throw new Error("rate limited");
}
const sigs = await rpc("getSignaturesForAddress", [address, { limit: 200 }]);
const pick = sigs.filter((s) => (onlyFailed ? s.err : !s.err)).slice(0, Number(limit));
fs.mkdirSync(`test/fixtures/candidates/${label}`, { recursive: true });
for (const s of pick) {
  let tx = null;
  try {
    tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
  } catch (e) {
    console.error("skip", s.signature, e.message.slice(0, 120));
  }
  if (!tx) continue;
  fs.writeFileSync(`test/fixtures/candidates/${label}/${s.signature}.json`, JSON.stringify(tx));
  await new Promise((r) => setTimeout(r, 350));
}
console.log(label, pick.length);
