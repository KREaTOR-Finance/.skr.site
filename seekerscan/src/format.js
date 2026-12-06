// Number and address formatting. Amounts are BigInt raw units + decimals so nothing is lost to floats.

export function shortAddress(a) {
  if (!a || a.length < 10) return a || "";
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

export function formatRaw(raw, decimals, { maxFraction } = {}) {
  let big = typeof raw === "bigint" ? raw : BigInt(raw);
  const neg = big < 0n;
  if (neg) big = -big;
  const d = Number(decimals) || 0;
  const base = 10n ** BigInt(d);
  const whole = big / base;
  let frac = d ? (big % base).toString().padStart(d, "0") : "";
  const wholeStr = whole.toLocaleString("en-US");
  // Show up to 4 significant fraction digits for small values, 2-4 for large ones.
  const limit = maxFraction ?? (whole >= 1000n ? 2 : whole >= 1n ? 4 : Math.min(d, 9));
  if (whole < 1n && frac) {
    const firstSig = frac.search(/[1-9]/);
    if (firstSig >= 0) frac = frac.slice(0, Math.min(d, Math.max(firstSig + 4, 2)));
  } else {
    frac = frac.slice(0, limit);
  }
  frac = frac.replace(/0+$/, "");
  return `${neg ? "-" : ""}${wholeStr}${frac ? "." + frac : ""}`;
}

export function lamportsToSol(lamports, opts) {
  return formatRaw(BigInt(Math.round(Number(lamports))), 9, opts);
}

// Helius gives tokenAmount as a decimal number. Convert it to raw BigInt safely via its string form.
export function decimalToRaw(value, decimals) {
  const s = typeof value === "number" ? value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 20 }) : String(value);
  const neg = s.startsWith("-");
  const [w, f = ""] = s.replace("-", "").split(".");
  const frac = (f + "0".repeat(decimals)).slice(0, decimals);
  const raw = BigInt((w || "0") + frac);
  return neg ? -raw : raw;
}
