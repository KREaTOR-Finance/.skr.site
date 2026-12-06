// Builds a DRAFT test set from saved candidates: picks real transactions per type and records the
// current output. Every draft line is then reviewed by hand against the raw transaction before it is
// accepted into test/testset.json (expected values are the reviewed truth, not just parser output).
import fs from "node:fs";
import path from "node:path";
import { rpcToEnhanced } from "../src/rpcAdapter.js";
import { explainTransaction } from "../src/explain.js";
import { renderPlain } from "../src/render.js";
const C = "test/fixtures/candidates";
const RAVEN = "7rpgivEYjebKAAmumP3AMta78N9L7oBaiuAHrY4a3csQ";
const pick = (dir, n, filter = () => true, viewer) =>
  fs.readdirSync(path.join(C, dir)).sort().map((f) => ({ dir, f, viewer })).filter(filter).slice(0, n);
const byPrefix = (dir, prefixes, viewer) => prefixes.map((p) => ({ dir, f: fs.readdirSync(path.join(C, dir)).find((f) => f.startsWith(p)), viewer }));
const plan = [
  // transfer
  ["transfer", byPrefix("raven", ["4GxZNgf4rK", "62NRNKyJco", "4hkENhhTgm", "65YR57Eieo", "2Vb6xKT8AA"], RAVEN)],
  ["transfer", byPrefix("senders", ["2Bakg6emE2", "5Woui33QvR", "5d3YfNoLiQ"], "ECAK6NDDih2z9Xsk6YW7m7hZ2VqavxPPew8Fe6f48xBR")],
  ["transfer", byPrefix("senders2", ["23gwCc5oPf", "3p5aDjdEt1", "39H2CwBN5y"], "5njZuDSS2WTFkvWWsgv8Q4TfQBuCASKJAztc5yF2qLWZ")],
  ["transfer", byPrefix("hotwallet", ["489ATeLR8S", "3v6fYwpocy"], "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9")],
  ["transfer", byPrefix("hotwallet", ["489ATeLR8S"], null)],
  ["transfer", byPrefix("skrmint", ["3qDzXKwLTq"], null)],
  // swap
  ["swap", byPrefix("raven", ["2Xj4RXBeWm", "2ccNinKQW3", "3iipsmKkea", "4T7mz7dsQr", "5ZRotyRJWv"], RAVEN)],
  ["swap", byPrefix("jupiter", ["2AaZHiEb2v", "3c22Xw9apj", "3oEwyqHSdk", "4Tk5Jkq3cR", "5NdoqJ9R2V", "3VWpZaPtGW", "gaS21Kk5fP"], null)],
  ["swap", byPrefix("skrmint", ["2KEyppCD1b", "3WTCBaF86B", "4MMNLcCuin"], null)],
  // stake
  ["stake", byPrefix("raven", ["2BZGFwpTNw", "3f6XnC9tJX", "667HgC9ekR", "29c6ZC5gSp"], RAVEN)],
  ["stake", pick("skrstake", 5).concat(pick("skrstake", 40, (x) => x.f.startsWith("3q2u8oRyge")))],
  // unstake
  ["unstake", byPrefix("raven", ["2cZpEUCBwp", "87ZrvJoPra"], RAVEN)],
  ["unstake", pick("skrstaking-mixed", 8)],
  ["unstake", byPrefix("nativestake", ["3PuYEMtKkc", "3j1puyoFyS", "5LcYx2G7PP", "4rNQ3yzADi", "3UuDYHXQhx"], null)],
  // nft
  ["nft", byPrefix("raven", ["3VaHMHaYsQ", "412Dctzs4K", "4yrxycDFGp"], RAVEN)],
  ["nft", byPrefix("bubblegum", ["3M8CiyMf3X", "4J9d9VcXdu", "28jEeGG8co"], null)],
  ["nft", pick("magiceden", 6, (x) => true)],
  ["nft", pick("tensor", 3)],
  // failed / unknown
  ["failed_unknown", pick("failed", 6).concat(pick("failedpump", 4))],
  ["failed_unknown", byPrefix("hotwallet", ["29zR8FfA3h", "2bmGRg6aLe", "3D7VczyQA9"], "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9")],
  ["failed_unknown", byPrefix("hotwallet", ["3D7VczyQA9", "4BLPDxzwD6"], null)],
];
const out = [];
fs.mkdirSync("test/fixtures/rpc", { recursive: true });
for (const [type, items] of plan) {
  for (const it of items) {
    if (!it?.f) continue;
    const raw = JSON.parse(fs.readFileSync(path.join(C, it.dir, it.f)));
    fs.writeFileSync(path.join("test/fixtures/rpc", it.f), JSON.stringify(raw));
    const card = explainTransaction(rpcToEnhanced(raw), { viewer: it.viewer || undefined });
    out.push({ type, file: `rpc/${it.f}`, viewer: it.viewer || null, from: it.dir, expectKind: card.kind, expectSentence: renderPlain(card.sentence, { you: card.you }), bestGuess: card.isBestGuess });
  }
}
fs.writeFileSync("test/testset.draft.json", JSON.stringify(out, null, 1));
for (const o of out) console.log(`${o.type.padEnd(14)} ${o.from.padEnd(16)} ${o.file.slice(4, 14)} [${o.expectKind}${o.bestGuess ? " BG" : ""}] ${o.expectSentence}`);
console.log(out.length);
