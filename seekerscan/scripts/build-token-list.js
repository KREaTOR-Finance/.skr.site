// Snapshots Jupiter's "verified" token tag (free, no key) into a compact bundled list.
// Source: https://lite-api.jup.ag/tokens/v2/tag?query=verified
import fs from "node:fs";
const res = await fetch("https://lite-api.jup.ag/tokens/v2/tag?query=verified");
if (!res.ok) throw new Error(`Jupiter token list HTTP ${res.status}`);
const list = await res.json();
const tokens = {};
for (const t of list) {
  if (!t.id || !t.symbol || typeof t.decimals !== "number") continue;
  tokens[t.id] = [t.symbol.trim(), t.decimals, (t.name || "").trim()];
}
const out = { source: "Jupiter verified token tag (lite-api.jup.ag/tokens/v2/tag?query=verified)", fetchedAt: new Date().toISOString(), count: Object.keys(tokens).length, tokens };
fs.writeFileSync("src/data/verified-tokens.json", JSON.stringify(out));
console.log("wrote", out.count, "tokens");
