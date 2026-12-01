// Finds real SKR staking-program transactions of each kind (stake / unstake / withdraw / cancel_unstake)
// using the official program's own log lines, via the free public Solana RPC.
import fs from "node:fs";
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const PROGRAM = "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ";
const want = { Unstake: 8, Withdraw: 8, CancelUnstake: 3 };
const got = { Unstake: 0, Withdraw: 0, CancelUnstake: 0 };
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
let before;
let scanned = 0;
fs.mkdirSync("test/fixtures/candidates/skrstaking-mixed", { recursive: true });
outer: for (let page = 0; page < 20; page++) {
  const sigs = await rpc("getSignaturesForAddress", [PROGRAM, { limit: 1000, before }]);
  if (!sigs.length) break;
  before = sigs[sigs.length - 1].signature;
  // sample every 7th signature to spread across users and time
  for (let i = 0; i < sigs.length; i += 7) {
    const s = sigs[i];
    if (s.err) continue;
    let tx;
    try { tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1 }]); } catch { continue; }
    scanned++;
    const logs = tx?.meta?.logMessages || [];
    const kind = logs.map((l) => l.match(/^Program log: Instruction: (Unstake|Withdraw|CancelUnstake)$/)?.[1]).find(Boolean);
    if (kind && got[kind] < want[kind]) {
      got[kind]++;
      fs.writeFileSync(`test/fixtures/candidates/skrstaking-mixed/${s.signature}.json`, JSON.stringify(tx));
      console.log(kind, s.signature);
    }
    if (Object.keys(want).every((k) => got[k] >= want[k])) break outer;
    if (scanned > 700) break outer;
    await new Promise((r) => setTimeout(r, 200));
  }
}
console.log("scanned", scanned, got);
