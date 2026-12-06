// Saves Helius's parsed version of every test-set transaction (public chain data) as fixtures.
// Needs HELIUS_API_KEY in the environment; the key is never written anywhere.
import fs from "node:fs";
const key = process.env.HELIUS_API_KEY;
if (!key) throw new Error("HELIUS_API_KEY not set");
const set = JSON.parse(fs.readFileSync(new URL("../test/testset.json", import.meta.url)));
const sigs = set.map((e) => e.file.replace(/^rpc\//, "").replace(/\.json$/, ""));
fs.mkdirSync(new URL("../test/fixtures/helius-real/", import.meta.url), { recursive: true });
for (let i = 0; i < sigs.length; i += 50) {
  const r = await fetch(`https://mainnet.helius-rpc.com/v0/transactions?api-key=${encodeURIComponent(key)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ transactions: sigs.slice(i, i + 50) }) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  for (const tx of await r.json()) fs.writeFileSync(new URL(`../test/fixtures/helius-real/${tx.signature}.json`, import.meta.url), JSON.stringify(tx, null, 1));
}
console.log("saved", fs.readdirSync(new URL("../test/fixtures/helius-real/", import.meta.url)).length);
