// Live test: pulls recent history for real wallets through Helius (key from env only), then runs the
// same code path the app uses (Helius history + raw chain data + parser) and prints what each card says.
// Usage: HELIUS_API_KEY=... node scripts/live-check.js <wallet> [<wallet> ...]   (writes results to $OUT if set)
import fs from "node:fs";
import { rpcToEnhanced, mergeHelius } from "../src/rpcAdapter.js";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";

const key = process.env.HELIUS_API_KEY;
if (!key) { console.log("HELIUS_API_KEY not set"); process.exit(1); }
const K = encodeURIComponent(key);
const RPC = `https://mainnet.helius-rpc.com/?api-key=${K}`;
async function rpc(method, params) {
  for (let a = 0; a < 4; a++) {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (r.status === 429) { await new Promise((x) => setTimeout(x, 800 * (a + 1))); continue; }
    return (await r.json()).result;
  }
  return null;
}
const wallets = process.argv.slice(2);
const per = Number(process.env.PER || 15);
const rows = [];
// "program:<address>" mode: take recent signatures that touch a program/account, view each from its fee payer.
// FAILED=1 keeps only failed ones.
const programArgs = wallets.filter((w) => w.startsWith("program:"));
for (const pa of programArgs) {
  const addr = pa.slice(8);
  const sigs = (await rpc("getSignaturesForAddress", [addr, { limit: Number(process.env.SCAN || 150) }])) || [];
  const chosen = sigs.filter((x) => (process.env.FAILED ? x.err : true)).slice(0, per);
  for (const sg of chosen) {
    const raw = await rpc("getTransaction", [sg.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
    if (!raw) continue;
    const tx = rpcToEnhanced(raw, sg.signature);
    let card;
    try { card = explainTransaction(tx, {}); } catch (e) { rows.push({ w: addr, sig: sg.signature, kind: "CRASH", sentence: String(e.message), bg: false }); continue; }
    rows.push({ w: addr, sig: sg.signature, kind: card.kind, sentence: renderPlain(card.sentence, { you: card.you }), bg: card.isBestGuess, htype: "-" });
  }
}
for (const w of wallets.filter((w) => !w.startsWith("program:"))) {
  const r = await fetch(`https://mainnet.helius-rpc.com/v0/addresses/${w}/transactions?api-key=${K}&limit=${per}&token-accounts=balanceChanged`);
  if (!r.ok) { console.log(`history ${w.slice(0, 6)}: HTTP ${r.status}`); continue; }
  const hs = await r.json();
  for (const h of hs) {
    const raw = await rpc("getTransaction", [h.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }]);
    const tx = raw ? mergeHelius(rpcToEnhanced(raw, h.signature), h) : h;
    let card;
    try { card = explainTransaction(tx, { viewer: w }); } catch (e) { rows.push({ w, sig: h.signature, kind: "CRASH", sentence: String(e.message), bg: false, htype: h.type }); continue; }
    rows.push({ w, sig: h.signature, kind: card.kind, sentence: renderPlain(card.sentence, { you: card.you }), bg: card.isBestGuess, htype: h.type, hsrc: h.source, steps: card.steps.length });
  }
}
fs.writeFileSync(process.env.OUT || "live-results.json", JSON.stringify(rows, null, 1));
const by = {};
for (const x of rows) { const b = (by[x.kind] ||= { n: 0, bg: 0 }); b.n++; if (x.bg) b.bg++; }
console.log(JSON.stringify(by), "total", rows.length, "best-guess", rows.filter((x) => x.bg).length);
