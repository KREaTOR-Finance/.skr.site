// Works out what the user typed into the single search bar: a wallet, a transaction signature, or a .skr name.
import { base58Decode, isBase58 } from "./base58.js";

export function detectQuery(raw) {
  const q = String(raw || "").trim().replace(/^https?:\/\/(www\.)?solscan\.io\/(tx|account)\//, "").replace(/[?#].*$/, "");
  if (!q) return { kind: "empty" };
  // 63 is the DNS label max (RFC 1035) and the shared .skr limit used by host routing.
  if (/^[a-z0-9-]{1,63}(\.skr)$/i.test(q)) return { kind: "skr", name: q.toLowerCase() };
  if (/^[a-z0-9-]{1,63}\.skr\.site$/i.test(q)) return { kind: "skr", name: q.toLowerCase().replace(/\.site$/, "") };
  if (isBase58(q)) {
    let len = 0;
    try {
      len = base58Decode(q).length;
    } catch {
      len = 0;
    }
    if (len === 32) return { kind: "wallet", address: q };
    if (len === 64) return { kind: "signature", signature: q };
  }
  if (/^[a-z0-9-]{1,63}$/i.test(q) && !/^[1-9A-HJ-NP-Za-km-z]{32,}$/.test(q)) return { kind: "skr", name: `${q.toLowerCase()}.skr`, guessed: true };
  return { kind: "invalid" };
}
