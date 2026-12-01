// Token naming. Only the bundled Jupiter "verified" snapshot (plus native SOL) counts as verified.
// A symbol that came from a token's own metadata can be set by anyone, so it is a Best guess.
import verified from "./data/verified-tokens.json" with { type: "json" };

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const SKR_MINT = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";

const extraUnverified = new Map(); // mint -> { symbol, decimals } from on-chain metadata (Helius DAS)

export function rememberMetadataSymbol(mint, symbol, decimals) {
  if (!mint || !symbol) return;
  extraUnverified.set(mint, { symbol: String(symbol).slice(0, 16), decimals });
}

export function tokenInfo(mint) {
  if (!mint || mint === "SOL") return { mint: SOL_MINT, symbol: "SOL", decimals: 9, verified: true };
  const v = verified.tokens[mint];
  if (v) return { mint, symbol: v[0], decimals: v[1], name: v[2], verified: true };
  const meta = extraUnverified.get(mint);
  if (meta) return { mint, symbol: meta.symbol, decimals: meta.decimals, verified: false, fromMetadata: true };
  return { mint, symbol: null, decimals: null, verified: false };
}

export const TOKEN_LIST_SOURCE = { source: verified.source, fetchedAt: verified.fetchedAt, count: verified.count };
