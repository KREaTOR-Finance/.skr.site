// Runs the parser over the reviewed real-transaction test set and prints, per type:
// how many cards were correct (right kind AND the reviewed sentence) and how many carried "Best guess".
import fs from "node:fs";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";

export function runTestset() {
  const set = JSON.parse(fs.readFileSync(new URL("../test/testset.json", import.meta.url)));
  const rows = [];
  for (const e of set) {
    const raw = JSON.parse(fs.readFileSync(new URL(`../test/fixtures/${e.file}`, import.meta.url)));
    const tx = raw.transaction ? rpcToEnhanced(raw) : raw;
    const card = explainTransaction(tx, { viewer: e.viewer || undefined });
    const sentence = renderPlain(card.sentence, { you: card.you });
    rows.push({ ...e, gotKind: card.kind, gotSentence: sentence, bestGuess: card.isBestGuess, correct: card.kind === e.expectKind && sentence === e.expectSentence });
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = runTestset();
  const types = ["transfer", "swap", "stake", "unstake", "nft", "failed_unknown"];
  console.log("type            cards  correct  best-guess");
  let T = 0, C = 0, B = 0;
  for (const t of types) {
    const r = rows.filter((x) => x.type === t);
    const c = r.filter((x) => x.correct).length;
    const b = r.filter((x) => x.bestGuess).length;
    T += r.length; C += c; B += b;
    console.log(`${t.padEnd(15)} ${String(r.length).padStart(5)}  ${String(c).padStart(7)}  ${String(b).padStart(10)}`);
  }
  console.log(`${"TOTAL".padEnd(15)} ${String(T).padStart(5)}  ${String(C).padStart(7)}  ${String(B).padStart(10)}   (best guess ${(100 * B / T).toFixed(1)}%, bar is 20%)`);
  for (const r of rows.filter((x) => !x.correct)) console.log(`\nMISS ${r.file}\n  expected [${r.expectKind}] ${r.expectSentence}\n  got      [${r.gotKind}] ${r.gotSentence}`);
  if (process.argv.includes("--json")) fs.writeFileSync("testset-results.json", JSON.stringify(rows, null, 1));
}
