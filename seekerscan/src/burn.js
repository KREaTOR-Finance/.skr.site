// The official SKR buy-and-burn program (Solana Mobile). Sources, all checked on 2026-12-01:
//  - Announcement: https://solanamobile.com/blog/skr-buy-and-burns-are-live (Nov 3, 2026) names the wallet below,
//    the start date (Oct 15, 2026), the funding (Solana Mobile validator commission + Seed Vault Wallet fees)
//    and says every buy and burn can be verified on-chain at that address.
//  - Dashboard + FAQ: https://solanamobile.com/skr#buyandburn (same mint and the monthly formula).
//  - Mint: https://docs.solanamobile.com/solana-mobile-stack/skr
// It is a wallet, not a custom on-chain program: it buys SKR on the open market, then signs a plain SPL Token
// burnChecked from its own SKR account with the memo "Solana Mobile burn".
import snapshot from "./data/skr-burns.json" with { type: "json" };
import { SKR_MINT } from "./tokens.js";

export const BURN_WALLET = "AFuZE1beQGWVBHMHUPJf2BSmhj7W5fotjGWeKpi8W3Sf";
export const BURN_MEMO = "Solana Mobile burn";
export const SKR_DECIMALS = 6;
export const SKR_INITIAL_SUPPLY_RAW = 10_000_000_000n * 10n ** 6n; // official: "Initial total supply: 10 billion SKR"
export const BURN_SOURCES = {
  announcement: "https://solanamobile.com/blog/skr-buy-and-burns-are-live",
  dashboard: "https://solanamobile.com/skr#buyandburn",
  mintDocs: "https://docs.solanamobile.com/solana-mobile-stack/skr",
};
export const BURN_SNAPSHOT = snapshot;

export const isBurnWallet = (a) => a === BURN_WALLET;
export const solscanTx = (sig) => `https://solscan.io/tx/${sig}`;
export const solscanAccount = (a) => `https://solscan.io/account/${a}`;

// Facts for the card sentence (same shape the parser uses).
export const burnAmountFact = (raw) => ({ t: "amount", raw: String(raw), decimals: SKR_DECIMALS, mint: SKR_MINT, symbol: "SKR", verified: true, fromMetadata: false });
export const burnSentence = (raw) => ({ key: "bb.burned", facts: { amount: burnAmountFact(raw) } });

// Reads a (rpcToEnhanced-shaped or raw jsonParsed) top-level instruction list and returns the SKR the official
// wallet burned in this transaction, or null. Authority AND mint must match; the memo is only a supporting detail.
export function officialBurnRaw(instructions) {
  let total = 0n;
  let found = false;
  for (const ix of instructions || []) {
    const p = ix._parsed || ix.parsed;
    if (!p || !/^burn(Checked)?$/.test(p.type || "")) continue;
    const i = p.info || {};
    if (i.mint !== SKR_MINT || (i.authority || i.multisigAuthority) !== BURN_WALLET) continue;
    total += BigInt(i.tokenAmount?.amount ?? i.amount ?? 0);
    found = true;
  }
  return found ? total : null;
}

// Total burned = bundled snapshot (verified from chain) + newer burns found live. Pure, so it can be tested.
export function combineBurns(snap, live) {
  const seen = new Set(snap.burns.map((b) => b.sig));
  const extra = (live || []).filter((b) => !seen.has(b.sig));
  const all = [...snap.burns, ...extra].sort((a, b) => b.time - a.time);
  const total = all.reduce((t, b) => t + BigInt(b.raw), 0n);
  return { all, total, liveCount: extra.length };
}

// Share of the official initial 10B supply, as a string like "0.0287%". Uses BigInt so nothing is rounded early.
export function percentOfInitial(rawBurned) {
  const ppm = (BigInt(rawBurned) * 10_000_000n) / SKR_INITIAL_SUPPLY_RAW; // 1e-5 percent units
  const pct = Number(ppm) / 100_000;
  return `${pct.toFixed(4)}%`;
}
