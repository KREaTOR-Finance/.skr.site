// Runs the parser over the reviewed real-transaction test set and prints, per type:
// how many cards were correct (right kind AND the reviewed sentence) and how many carried "Best guess".
import fs from "node:fs";
import { rpcToEnhanced, mergeHelius } from "../src/rpcAdapter.js";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";

export function runTestset({ helius = false } = {}) {
  const set = JSON.parse(fs.readFileSync(new URL("../test/testset.json", import.meta.url)));
  const rows = [];
  for (const e of set) {
    const raw = JSON.parse(fs.readFileSync(new URL(`../test/fixtures/${e.file}`, import.meta.url)));
    let tx = raw.transaction ? rpcToEnhanced(raw) : raw;
    if (helius && raw.transaction) {
      const hp = new URL(`../test/fixtures/helius-real/${e.file.replace(/^rpc\//, "")}`, import.meta.url);
      if (fs.existsSync(hp)) tx = mergeHelius(tx, JSON.parse(fs.readFileSync(hp)));
    }
    const card = explainTransaction(tx, { viewer: e.viewer || undefined });
    const sentence = renderPlain(card.sentence, { you: card.you });
    rows.push({ ...e, gotKind: card.kind, gotSentence: sentence, bestGuess: card.isBestGuess, correct: card.kind === e.expectKind && sentence === ((helius && e.expectSentenceHelius) || e.expectSentence) });
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = runTestset({ helius: process.argv.includes("--helius") });
  const types = ["transfer", "swap", "stake", "unstake", "nft", "failed_unknown"];
  console.log(process.argv.includes("--helius") ? "[Helius mode: real Helius labels over raw chain data]" : "[Public RPC mode]");
  console.log("type            cards  correct  best-guess");
  let T = 0, C = 0, B = 0;
  for (const t of types) {
    const r = rows.filter((x) => x.type === t && !x.focus);
    const c = r.filter((x) => x.correct).length;
    const b = r.filter((x) => x.bestGuess).length;
    T += r.length; C += c; B += b;
    console.log(`${t.padEnd(15)} ${String(r.length).padStart(5)}  ${String(c).padStart(7)}  ${String(b).padStart(10)}`);
  }
  console.log(`${"TOTAL".padEnd(15)} ${String(T).padStart(5)}  ${String(C).padStart(7)}  ${String(B).padStart(10)}   (best guess ${(100 * B / T).toFixed(1)}%, bar is 20%)`);
  const focus = rows.filter((x) => x.focus);
  console.log(`\nplus ${focus.length} hand-picked odd cases from the live run: ${focus.filter((x) => x.correct).length} correct, ${focus.filter((x) => x.bestGuess).length} Best guess (not counted above)`);
  for (const r of rows.filter((x) => !x.correct)) console.log(`\nMISS ${r.file}\n  expected [${r.expectKind}] ${r.expectSentence}\n  got      [${r.gotKind}] ${r.gotSentence}`);
  if (process.argv.includes("--json")) fs.writeFileSync("testset-results.json", JSON.stringify(rows, null, 1));
}
