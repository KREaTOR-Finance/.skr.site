import { test } from "node:test";
import assert from "node:assert/strict";
import { detectQuery } from "../src/detect.js";
import { formatRaw } from "../src/format.js";

test("search bar detection", () => {
  assert.deepEqual(detectQuery("raven.skr"), { kind: "skr", name: "raven.skr" });
  assert.deepEqual(detectQuery("  Raven.SKR "), { kind: "skr", name: "raven.skr" });
  assert.deepEqual(detectQuery("raven.skr.site"), { kind: "skr", name: "raven.skr" });
  assert.equal(detectQuery("raven").kind, "skr");
  assert.deepEqual(detectQuery("7rpgivEYjebKAAmumP3AMta78N9L7oBaiuAHrY4a3csQ"), { kind: "wallet", address: "7rpgivEYjebKAAmumP3AMta78N9L7oBaiuAHrY4a3csQ" });
  const sig = "5rfFLBUp5YPr6rC2g1KBBW8LGZBcZ8Lvs7gKAdgrBjmQvFf6EKkgc5cpAQUTwGxDJbNqtLYkjV5vS5zVK4tb6JtP";
  assert.deepEqual(detectQuery(sig), { kind: "signature", signature: sig });
  assert.deepEqual(detectQuery(`https://solscan.io/tx/${sig}`), { kind: "signature", signature: sig });
  assert.equal(detectQuery("not a thing!").kind, "invalid");
  assert.equal(detectQuery("").kind, "empty");
});

test("amount formatting", () => {
  assert.equal(formatRaw(250000000n, 6), "250");
  assert.equal(formatRaw(2600500000n, 6), "2,600.5");
  assert.equal(formatRaw(1n, 9), "0.000000001");
  assert.equal(formatRaw(4015361179n, 9), "4.0153");
  assert.equal(formatRaw(-7500n, 9), "-0.0000075");
});

test("search accepts a 63-character .skr label and rejects 64", () => {
  const ok = "a".repeat(63);
  const tooLong = "a".repeat(64);
  assert.deepEqual(detectQuery(`${ok}.skr`), { kind: "skr", name: `${ok}.skr` });
  assert.equal(detectQuery(`${tooLong}.skr`).kind, "invalid");
  // A 63-char hyphenated label is a .skr guess; 64 is invalid.
  const hyphenated = `${"b".repeat(62)}-`;
  assert.equal(detectQuery(hyphenated).kind, "skr");
  assert.equal(detectQuery(`${hyphenated}x`).kind, "invalid");
});
