// Dev helper: print the plain sentence for every saved candidate transaction.
import fs from "node:fs";
import path from "node:path";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";
const [dir, viewer] = process.argv.slice(2);
for (const f of fs.readdirSync(dir)) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, f)));
  const tx = rpcToEnhanced(raw);
  const card = explainTransaction(tx, { viewer });
  console.log(`${f.slice(0, 10)} [${card.kind}${card.isBestGuess ? " BG:" + card.bestGuess.key : ""}] ${renderPlain(card.sentence, { you: card.you })}`);
}
