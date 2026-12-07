// Small, pure formatting helpers for the Seeker Ecosystem sections.
export function skr(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function skrShort(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e8 ? 0 : 2)}M`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return skr(n, a < 10 ? 2 : 0);
}

export function short(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}

export function ago(at: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.round(now - at));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

export function countdown(until: number, now = Date.now() / 1000): string {
  const s = Math.round(until - now);
  if (s <= 0) return "ready to withdraw";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m left` : `${m}m left`;
}

export function clock(at: number): string {
  return new Date(at * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function secs(n: number | null): string {
  if (n === null) return "—";
  if (n < 120) return `${n}s`;
  if (n < 7200) return `${Math.round(n / 60)}m`;
  return `${Math.round(n / 3600)}h`;
}

export const solscanTx = (sig: string) => `https://solscan.io/tx/${sig}`;
export const solscanAcct = (a: string) => `https://solscan.io/account/${a}`;
export const skrSite = (name: string) => `https://${name.replace(/\.skr$/, "")}.skr.site`;
