import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { BURN_WALLET, BURN_SNAPSHOT, combineBurns, percentOfInitial, officialBurnRaw } from "../src/burn.js";

const rpc = (sig) => JSON.parse(fs.readFileSync(new URL(`./fixtures/rpc/${sig}.json`, import.meta.url)));
const BURN = "uGujZcby6SeccpSXnHfujHjUVZYeUUDdAdQ89se2KPR8N1NjdHFGXPd16sVqJy34VdYidrGMPzzwFfaXczUSUZ4";
const BUY_JUP = "2VuhyPD8af5aRVBeK22fkaig34T4DdhgBigg8XC7L9KfLfU4rovi31S4QGG8VgysWgRMsmsDTQnqhNUAX9qJrQh8";
const BUY_RFQ = "3PwKh1ffCSNgfwiXbMpCaisitruDxUhTjVTNtHDmgJZSZEevuAkoMUGWEWK8mJqSLxFkS77UJW4bmYSrTZDsLen7";
const say = (c) => renderPlain(c.sentence, { you: c.you });

test("official daily burn reads as a buy-and-burn sentence, from any point of view", () => {
  for (const viewer of [undefined, BURN_WALLET, "SomeoneElse1111111111111111111111111111111111"]) {
    const c = explainTransaction(rpcToEnhanced(rpc(BURN), BURN), { viewer });
    assert.equal(c.kind, "burn");
    assert.equal(say(c), "The Seeker buy-and-burn program burned 62,345.27 SKR");
    assert.equal(c.isBestGuess, false);
    assert.equal(c.solscanUrl, `https://solscan.io/tx/${BURN}`);
  }
});

test("the Jupiter swap that fed the burn is explained as a purchase", () => {
  const c = explainTransaction(rpcToEnhanced(rpc(BUY_JUP), BUY_JUP), { viewer: BURN_WALLET });
  assert.equal(say(c), "The Seeker buy-and-burn program bought 62,345.27 SKR on the open market, to burn it");
  assert.equal(c.isBestGuess, false);
});

test("the Jupiter RFQ fill (Order Engine) is explained as a purchase too", () => {
  const c = explainTransaction(rpcToEnhanced(rpc(BUY_RFQ), BUY_RFQ));
  assert.equal(c.kind, "burn");
  assert.match(say(c), /^The Seeker buy-and-burn program bought [\d,.]+ SKR on the open market/);
  assert.equal(c.isBestGuess, false);
});

test("a purchase through a program we can't verify is a Best guess on the verb", () => {
  const raw = rpc(BUY_RFQ);
  const s = JSON.stringify(raw).replaceAll("61DFfeTKM7trxYcPQCM78bJ794ddZprZpAwAnLiwTpYH", "UnknownProgram1111111111111111111111111111111");
  const c = explainTransaction(rpcToEnhanced(JSON.parse(s), BUY_RFQ));
  assert.equal(c.isBestGuess, true);
  assert.match(say(c), /bought/);
  assert.equal(c.bestGuess.part, "action");
});

test("a burn of SKR by anyone other than the official wallet is NOT called the program", () => {
  const s = JSON.stringify(rpc(BURN)).replaceAll(BURN_WALLET, "ImpostorWallet11111111111111111111111111111111");
  const tx = rpcToEnhanced(JSON.parse(s), BURN);
  assert.equal(officialBurnRaw(tx.instructions), null);
  const c = explainTransaction(tx, { viewer: "ImpostorWallet11111111111111111111111111111111" });
  assert.doesNotMatch(say(c), /buy-and-burn/);
});

test("an ordinary SKR transfer into the official wallet is not a purchase", () => {
  const tx = {
    signature: "x".repeat(88), feePayer: "Sender1111111111111111111111111111111111111", fee: 5000, timestamp: 1, instructions: [],
    tokenTransfers: [{ fromUserAccount: "Sender1111111111111111111111111111111111111", toUserAccount: BURN_WALLET, mint: "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3", _raw: "1000000", _decimals: 6, tokenAmount: 1 }],
    nativeTransfers: [], accountData: [],
  };
  const c = explainTransaction(tx, { viewer: "Sender1111111111111111111111111111111111111" });
  assert.doesNotMatch(say(c), /bought|buy-and-burn program/);
});

test("burn totals: bundled snapshot, newer live burns, no double counting", () => {
  assert.equal(BURN_SNAPSHOT.burnsCount, 50);
  assert.equal(BURN_SNAPSHOT.burns.length, 50);
  assert.equal(BURN_SNAPSHOT.burnedRawTotal, "3149933588864");
  assert.equal(BURN_SNAPSHOT.burnsMissingMemo, 0);
  const base = combineBurns(BURN_SNAPSHOT, []);
  assert.equal(base.total, 3149933588864n);
  assert.equal(base.all[0].sig, BURN_SNAPSHOT.burns.at(-1).sig); // newest first
  const live = [{ sig: "NEW1", time: BURN_SNAPSHOT.burns.at(-1).time + 86400, raw: "1000000" }, { sig: BURN, time: 1, raw: "62345275803" }];
  const more = combineBurns(BURN_SNAPSHOT, live);
  assert.equal(more.total, 3149933588864n + 1000000n);
  assert.equal(more.liveCount, 1);
  assert.equal(more.all[0].sig, "NEW1");
});

test("share of the official 10B initial supply", () => {
  assert.equal(percentOfInitial(3149933588864n), "0.0315%");
  assert.equal(percentOfInitial(0n), "0.0000%");
});
