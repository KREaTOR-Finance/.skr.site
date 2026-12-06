import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { explainTransaction } from "../src/explain.js";
import { renderPlain, renderCard } from "../src/render.js";
import { rememberMetadataSymbol } from "../src/tokens.js";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { runTestset } from "../scripts/testset-report.js";

const load = (p) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${p}`, import.meta.url)));
const shaped = load("helius/shaped-examples.json");
const say = (card) => renderPlain(card.sentence, { you: card.you });
const W = "WaLLet1111111111111111111111111111111111111";

test("Helius docs example: plain SOL transfer", () => {
  const card = explainTransaction(load("helius/docs-transfer.json"));
  assert.equal(card.kind, "transfer");
  assert.equal(say(card), "You sent 0.1 SOL to FXvS…hkuD");
  assert.equal(card.isBestGuess, false);
  assert.equal(card.solscanUrl, "https://solscan.io/tx/5rfFLBUp5YPr6rC2g1KBBW8LGZBcZ8Lvs7gKAdgrBjmQvFf6EKkgc5cpAQUTwGxDJbNqtLYkjV5vS5zVK4tb6JtP");
});

test("same transfer seen by the receiver, with a .skr name", () => {
  const card = explainTransaction(load("helius/docs-transfer.json"), { viewer: "FXvStt8aeQHMGKDgqaQ2HXWfJsXnqiKSoBEpHJahkuD" });
  assert.equal(renderPlain(card.sentence, { names: { M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K: "raven.skr" } }), "You received 0.1 SOL from raven.skr");
});

test("Helius SWAP label names the venue even when the program is not in our list", () => {
  const card = explainTransaction(shaped.swap_jupiter_label, { viewer: W });
  assert.equal(card.kind, "swap");
  assert.equal(say(card), "You swapped 25 USDC for 2,600.5 SKR on Jupiter");
  assert.equal(card.isBestGuess, false);
});

test("swap through an unverified program is a Best guess with the verb underlined", () => {
  const card = explainTransaction(shaped.swap_unknown_program, { viewer: W });
  assert.equal(card.kind, "swap");
  assert.equal(card.isBestGuess, true);
  const r = renderCard(card);
  assert.deepEqual(r.sentence.filter((s) => s.uncertain).map((s) => s.text), ["swapped"]);
  assert.match(r.bestGuess.map((s) => s.text).join(""), /couldn't verify the program/);
});

test("Helius NFT sale event", () => {
  const card = explainTransaction(shaped.nft_sale_event);
  assert.equal(card.kind, "nft");
  assert.equal(say(card), "You bought an NFT (NftM…1111) for 1.5 SOL on Magic Eden");
});

test("Helius compressed NFT transfer event", () => {
  const card = explainTransaction(shaped.compressed_transfer_event);
  assert.equal(say(card), "You sent an NFT (Asse…1111) to NewO…1111");
});

test("failed transaction", () => {
  const card = explainTransaction(shaped.failed);
  assert.equal(card.kind, "failed");
  assert.equal(card.status, "failed");
  assert.equal(say(card), "Your transaction failed, so nothing moved except the 0.0000075 SOL fee");
  assert.equal(renderPlain(card.steps[0]), "It tried to use Jupiter");
});

test("unknown token stays as its address; a metadata-only name becomes a Best guess", () => {
  let card = explainTransaction(shaped.metadata_named_token, { viewer: W });
  assert.equal(say(card), "You received 1,000 tokens (Meme…1111) from SeNd…1111");
  assert.equal(card.isBestGuess, false);
  rememberMetadataSymbol("MemeMint11111111111111111111111111111111111", "MEME", 6);
  card = explainTransaction(shaped.metadata_named_token, { viewer: W });
  assert.equal(say(card), "You received 1,000 MEME from SeNd…1111");
  assert.equal(card.isBestGuess, true);
  assert.equal(card.bestGuess.part, "token");
});

test("SKR staking decodes the same without RPC-only extras (Helius has no logs)", () => {
  const set = JSON.parse(fs.readFileSync(new URL("./testset.json", import.meta.url)));
  for (const e of set.filter((x) => x.from === "skrstaking-mixed" || x.from === "skrstake" || x.from === "bubblegum")) {
    const tx = rpcToEnhanced(load(e.file));
    const helius = JSON.parse(JSON.stringify(tx, (k, v) => (k.startsWith("_") ? undefined : v)));
    const card = explainTransaction(helius, { viewer: e.viewer || tx.feePayer });
    assert.equal(card.kind, e.expectKind, e.file);
    assert.equal(say(card), e.expectSentence, e.file);
  }
});

test("real test set: at least 95% correct and Best guess under 1 in 5 for every type", () => {
  // "focus" entries were picked on purpose as hard or odd cases (selection bias), so they are checked for
  // correctness but left out of the Best guess rate. The rate is measured on the unbiased sample.
  const all = runTestset();
  assert.ok(all.every((r) => r.correct || !r.focus), "every focus case must be correct");
  const rows = all.filter((r) => !r.focus);
  const correct = rows.filter((r) => r.correct).length;
  assert.ok(correct / rows.length >= 0.95, `${correct}/${rows.length} correct`);
  for (const type of new Set(rows.map((r) => r.type))) {
    const r = rows.filter((x) => x.type === type);
    const bg = r.filter((x) => x.bestGuess).length;
    assert.ok(bg / r.length <= 0.2, `${type}: ${bg}/${r.length} best guess`);
  }
});
