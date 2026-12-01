// Re-runs the reviewed test set through Helius's own parser (Enhanced Transactions) instead of raw RPC.
// Needs a free key in the environment: HELIUS_API_KEY=... npm run helius-check
// The key is read from process.env only and is never printed or written anywhere.
import fs from "node:fs";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";

const key = process.env.HELIUS_API_KEY;
if (!key) {
  console.log("HELIUS_API_KEY is not set; skipping the Helius-mode check.");
  process.exit(0);
}
const set = JSON.parse(fs.readFileSync(new URL("../test/testset.json", import.meta.url)));
const sigs = set.map((e) => e.file.replace(/^rpc\//, "").replace(/\.json$/, ""));
const byId = new Map();
for (let i = 0; i < sigs.length; i += 50) {
  const r = await fetch(`https://mainnet.helius-rpc.com/v0/transactions?api-key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transactions: sigs.slice(i, i + 50) }),
  });
  if (!r.ok) {
    console.log(`Helius answered HTTP ${r.status}; check the key.`);
    process.exit(1);
  }
  for (const tx of await r.json()) byId.set(tx.signature, tx);
}
const types = ["transfer", "swap", "stake", "unstake", "nft", "failed_unknown"];
const stats = Object.fromEntries(types.map((t) => [t, { n: 0, same: 0, bg: 0 }]));
const diffs = [];
set.forEach((e, i) => {
  const tx = byId.get(sigs[i]);
  if (!tx) return;
  const card = explainTransaction(tx, { viewer: e.viewer || undefined });
  const s = renderPlain(card.sentence, { you: card.you });
  const st = stats[e.type];
  st.n++;
  if (card.kind === e.expectKind && s === e.expectSentence) st.same++;
  else diffs.push(`${sigs[i].slice(0, 10)}  expected: ${e.expectSentence}\n            helius:   [${card.kind}] ${s}`);
  if (card.isBestGuess) st.bg++;
});
console.log("type            cards  same-as-reviewed  best-guess");
for (const t of types) console.log(`${t.padEnd(15)} ${String(stats[t].n).padStart(5)}  ${String(stats[t].same).padStart(16)}  ${String(stats[t].bg).padStart(10)}`);
for (const d of diffs) console.log(`\n${d}`);
