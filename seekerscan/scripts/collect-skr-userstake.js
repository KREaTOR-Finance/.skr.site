// For SKR withdraw transactions we already have, walk the user's own stake account history
// (only the staking program touches it) to find their real Unstake / CancelUnstake transactions.
import fs from "node:fs";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const PROGRAM = "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ";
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
const dir = "test/fixtures/candidates/skrstaking-mixed";
const seen = new Set(fs.readdirSync(dir).map((f) => f.replace(".json", "")));
const userStakes = new Set();
for (const f of fs.readdirSync(dir)) {
  const tx = JSON.parse(fs.readFileSync(`${dir}/${f}`));
  for (const ix of tx.transaction.message.instructions) if (ix.programId === PROGRAM) userStakes.add(ix.accounts[0]);
}
// also look at a few stakers with bigger stakes from the stake set
for (const f of fs.readdirSync("test/fixtures/candidates/skrstake")) {
  const tx = JSON.parse(fs.readFileSync(`test/fixtures/candidates/skrstake/${f}`));
  for (const ix of tx.transaction.message.instructions) if (ix.programId === PROGRAM) userStakes.add(ix.accounts[0]);
}
let saved = 0;
for (const us of userStakes) {
  const sigs = await rpc("getSignaturesForAddress", [us, { limit: 40 }]);
  for (const s of sigs) {
    if (s.err || seen.has(s.signature)) continue;
    const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }]).catch(() => null);
    await new Promise((r) => setTimeout(r, 200));
    const kind = (tx?.meta?.logMessages || []).map((l) => l.match(/^Program log: Instruction: (Unstake|CancelUnstake|Withdraw)$/)?.[1]).find(Boolean);
    if (!kind) continue;
    seen.add(s.signature);
    fs.writeFileSync(`${dir}/${s.signature}.json`, JSON.stringify(tx));
    console.log(kind, s.signature);
    saved++;
  }
  if (saved >= 14) break;
}
console.log("saved", saved, "from", userStakes.size, "stake accounts");
