import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { explainTransaction, pickPerspective } from "../src/explain.js";
import { renderCard, renderPlain } from "../src/render.js";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { findLinks, hasBait, cleanMemo } from "../src/memo.js";

const SIG = "3pSEVAuiHZTRJjHifpiQLpghFhEjBurFTj8xwhoQ2uP7yecfPhDn7Uu4X95PLtniAcLfNHnWmhYBNQn25o39TdHE";
const VIEWED = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa"; // moneysauce.skr owner, read-only in the tx
const SENDER = "JBkD4hNNggCKPjRM4M4dnEubD4m3rRsRvrCBUPegP5TT";
const MEMO = "Loyal 账户恢复/资产补发 https://loyal-recovery-center.web.app/";

const raw = () => JSON.parse(fs.readFileSync(new URL("./fixtures/rpc/" + SIG + ".json", import.meta.url)));
const example = () => rpcToEnhanced(raw(), SIG);
const say = (card) => renderPlain(card.sentence, { you: card.you });

// Same escaping the web card uses (app/components/seekerscan/ui.js).
const esc = (s) => String(s).replace(/[&'"<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const memoHtml = (memo) => '<div class="memo-box"><small>' + esc(memo.label) + '</small><p class="memo-text">' + esc(memo.text) + "</p></div>";

// Build a memo-only transaction in the enhanced shape, for cases we don't have on chain.
function memoTx({ text, signer = SENDER, extraIx = [], companions = [] }) {
  return {
    signature: "synthetic",
    fee: 5000,
    feePayer: signer,
    _signers: [signer],
    transactionError: null,
    nativeTransfers: [],
    tokenTransfers: [],
    accountData: [
      { account: signer, nativeBalanceChange: -5000, tokenBalanceChanges: [] },
      { account: VIEWED, nativeBalanceChange: 0, tokenBalanceChanges: [] },
    ],
    instructions: [
      ...companions.map((programId) => ({ programId, accounts: [], data: "" })),
      { programId: "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", accounts: [], data: "", _memo: text },
      ...extraIx,
    ],
  };
}

test("example memo spam warns the viewed wallet that did not sign", () => {
  const tx = example();
  assert.equal(tx.instructions[0]._memo, MEMO);
  const card = explainTransaction(tx, { viewer: VIEWED });
  assert.equal(card.kind, "memo");
  assert.equal(card.memo.unsolicited, true);
  assert.equal(say(card), "Someone else sent this so it would show up in your history. This transaction can't move your funds. Don't open the link.");
  assert.equal(card.memo.looksLikeScam, true);
  assert.equal(card.isBestGuess, true);
  const r = renderCard(card);
  assert.equal(r.memo.text, MEMO);
  assert.equal(r.memo.scamLabel, "Looks like a scam");
  const steps = card.steps.map((s) => renderPlain(s));
  assert.match(steps[0], /^No funds moved and no token permissions changed/);
  assert.match(steps[1], /can miss scams or flag harmless memos/);
  assert.equal(card.solscanUrl, "https://solscan.io/tx/" + SIG);
  assert.doesNotMatch([say(card), ...steps, renderPlain(card.bestGuess)].join(" ").replace(/not a confirmed scam/i, ""), /confirmed/i);
});

test("the sender who signed it is not warned as unsolicited", () => {
  const card = explainTransaction(example(), { viewer: SENDER });
  assert.notEqual(card.kind, "memo");
  assert.equal(card.memo.unsolicited, false);
  assert.equal(card.memo.looksLikeScam, false);
  assert.equal(card.isBestGuess, false);
  assert.doesNotMatch(say(card), /Someone else sent this/);
});

test("a bare signature search is told from the sender's view, so it is not warned", () => {
  assert.equal(pickPerspective(example()), SENDER);
});

test("a memo the viewer signed is not treated as someone else's spam", () => {
  const tx = memoTx({ text: "claim your airdrop at https://example.com/claim", signer: VIEWED });
  const card = explainTransaction(tx, { viewer: VIEWED });
  assert.notEqual(card.kind, "memo");
  assert.equal(card.memo.signed, true);
  assert.equal(card.memo.unsolicited, false);
  assert.doesNotMatch(say(card), /Someone else sent this/);
});

test("a harmless memo without a link is not flagged", () => {
  const card = explainTransaction(memoTx({ text: "gm, thanks for the coffee" }), { viewer: VIEWED });
  assert.notEqual(card.kind, "memo");
  assert.equal(card.memo.unsolicited, false);
  assert.equal(renderCard(card).memo.text, "gm, thanks for the coffee");
});

test("a harmless memo without a link is not flagged even with bait words", () => {
  const card = explainTransaction(memoTx({ text: "recovery phrase backup done" }), { viewer: VIEWED });
  assert.notEqual(card.kind, "memo");
});

test("an unsolicited memo with a link but no bait words warns without 'Looks like a scam'", () => {
  const card = explainTransaction(memoTx({ text: "see https://example.com/notes" }), { viewer: VIEWED });
  assert.equal(card.kind, "memo");
  assert.equal(card.memo.looksLikeScam, false);
  assert.equal(card.isBestGuess, false);
});

test("a bare domain counts as a link, and Compute Budget can ride along", () => {
  const card = explainTransaction(memoTx({ text: "Claim your reward at skr-airdrop.xyz", companions: ["ComputeBudget111111111111111111111111111111"] }), { viewer: VIEWED });
  assert.equal(card.kind, "memo");
  assert.equal(card.memo.looksLikeScam, true);
});

test("memo plus a token approval is not memo-only, so it never says permissions are unchanged", () => {
  const approve = { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", accounts: [], data: "", _parsed: { program: "spl-token", type: "approve", info: {} } };
  const card = explainTransaction(memoTx({ text: MEMO, extraIx: [approve] }), { viewer: VIEWED });
  assert.notEqual(card.kind, "memo");
  assert.equal(card.memo, undefined);
});

test("memo text with a link is escaped and not an anchor", () => {
  const tx = memoTx({ text: '<a href="https://evil.example">claim</a> <img src=x onerror=alert(1)> https://loyal-recovery-center.web.app/' });
  const card = explainTransaction(tx, { viewer: VIEWED });
  const html = memoHtml(renderCard(card).memo);
  assert.doesNotMatch(html, /<a\b|<img\b/i);
  assert.match(html, /&lt;a href=&quot;https:\/\/evil\.example&quot;&gt;/);
  assert.match(html, /https:\/\/loyal-recovery-center\.web\.app\//);
  const ui = fs.readFileSync(new URL("../../app/components/seekerscan/ui.js", import.meta.url), "utf8");
  const fn = ui.slice(ui.indexOf("function memoHtml"), ui.indexOf("function friendly"));
  assert.match(fn, /esc\(memo\.text\)/);
  assert.doesNotMatch(fn, /<a\b|href|onClick|data-addr/);
});

test("control and direction-override characters are stripped from memo text", () => {
  assert.equal(cleanMemo("a\u202eb\u0000c"), "abc");
});

test("lookalikes: disguised links are still caught, and ordinary dotted text is not a link", () => {
  assert.equal(findLinks("go to loyal-recovery-center[.]web[.]app now").length, 1);
  assert.equal(findLinks("hxxps://loyal-recovery-center.web.app").length, 1);
  assert.equal(findLinks("visit skr dot example dot com").length, 1);
  assert.equal(findLinks("paid 1.5 SOL, v2.0 release, e.g. nothing").length, 0);
  assert.equal(hasBait("账户恢复"), true);
  assert.equal(hasBait("Recovered funds"), true);
  assert.equal(hasBait("hello there"), false);
});
