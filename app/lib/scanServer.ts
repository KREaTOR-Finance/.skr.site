// Server-only helpers for the SeekerScan API routes. The Helius key lives in the server env var
// HELIUS_API_KEY (Vercel project settings). It is read only in seekerscan/src/net.js on the server,
// never returned to the browser, and scrubbed from any error text before it leaves here.
import { NextRequest, NextResponse } from "next/server";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;
export const isAddress = (s: string) => s.length >= 32 && s.length <= 44 && BASE58.test(s);
export const isSignature = (s: string) => s.length >= 64 && s.length <= 90 && BASE58.test(s);

// Small per-instance limiter so one visitor can't burn through our Helius credits.
const WINDOW_MS = 60_000;
const LIMIT = 40;
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimited(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "anon";
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + WINDOW_MS });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return false;
  }
  h.n += 1;
  return h.n > LIMIT;
}

function scrub(msg: string) {
  const key = (process.env.HELIUS_API_KEY || "").trim();
  let out = msg || "Something went wrong.";
  if (key) out = out.split(key).join("***");
  return out.replace(/api-key=[^&\s"']+/gi, "api-key=***").slice(0, 300);
}

const replacer = (_k: string, v: unknown) => (typeof v === "bigint" ? { $big: v.toString() } : v);

export function json(data: unknown, init: { status?: number; cache?: string } = {}) {
  return new NextResponse(JSON.stringify(data, replacer), {
    status: init.status ?? 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": init.cache ?? "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

export function fail(e: unknown) {
  const err = e as { message?: string; status?: number };
  const status = err?.status === 429 ? 429 : 502;
  return json({ error: scrub(String(err?.message || e)) }, { status });
}

export function tooMany() {
  return json({ error: "Too many requests right now. Wait a few seconds and try again." }, { status: 429 });
}

export function bad(msg: string) {
  return json({ error: msg }, { status: 400 });
}
