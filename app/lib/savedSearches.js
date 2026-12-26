// Saved searches: the wallet addresses and .skr names this browser has searched, kept in a first-party
// cookie (skr_saved_addresses) so they can be offered again as quick-pick chips. Nothing is sent to a server
// beyond the normal page request, and transaction signatures are never saved.
import { detectQuery } from "@/seekerscan/src/detect.js";

export const SAVED_COOKIE = "skr_saved_addresses";
export const MAX_SAVED = 8;
const MAX_AGE = 31536000;

// A wallet address or .skr name in the form we store, or null for anything else (empty, invalid, a signature).
export function savedValue(raw) {
  const d = detectQuery(raw);
  if (d.kind === "wallet") return d.address;
  if (d.kind === "skr") return d.name.toLowerCase();
  return null;
}

const keyOf = (v) => (v.endsWith(".skr") ? v.toLowerCase() : v);

// Newest first, no duplicates (.skr names compared case-insensitively), capped at MAX_SAVED.
export function addSaved(list, raw) {
  const v = savedValue(raw);
  const clean = normalizeList(list);
  if (!v) return clean;
  const k = keyOf(v);
  return [v, ...clean.filter((x) => keyOf(x) !== k)].slice(0, MAX_SAVED);
}

export function normalizeList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const v = savedValue(item);
    if (!v || seen.has(keyOf(v))) continue;
    seen.add(keyOf(v));
    out.push(v);
    if (out.length >= MAX_SAVED) break;
  }
  return out;
}

// Reads the list out of a document.cookie string. Bad or tampered cookies give an empty list.
export function parseSavedCookie(cookieString) {
  const m = String(cookieString || "").match(new RegExp("(?:^|;\\s*)" + SAVED_COOKIE + "=([^;]*)"));
  if (!m) return [];
  try {
    return normalizeList(JSON.parse(decodeURIComponent(m[1])));
  } catch {
    return [];
  }
}

export function savedCookieString(list, secure) {
  return SAVED_COOKIE + "=" + encodeURIComponent(JSON.stringify(normalizeList(list))) + "; Path=/; Max-Age=" + MAX_AGE + "; SameSite=Lax" + (secure ? "; Secure" : "");
}

export function clearCookieString(secure) {
  return SAVED_COOKIE + "=; Path=/; Max-Age=0; SameSite=Lax" + (secure ? "; Secure" : "");
}

const isSecure = () => typeof location !== "undefined" && location.protocol === "https:";

export function readSaved() {
  try {
    return parseSavedCookie(document.cookie);
  } catch {
    return [];
  }
}

export function rememberSearch(raw) {
  const v = savedValue(raw);
  if (!v) return readSaved();
  const next = addSaved(readSaved(), v);
  try {
    document.cookie = savedCookieString(next, isSecure());
  } catch {
    /* cookies blocked: chips just won't be remembered */
  }
  return next;
}

export function clearSaved() {
  try {
    document.cookie = clearCookieString(isSecure());
  } catch {
    /* ignore */
  }
  return [];
}

export function savedLabel(v) {
  return v.endsWith(".skr") || v.length <= 13 ? v : v.slice(0, 4) + "…" + v.slice(-4);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Chips for the saved searches. dataAttr is the attribute the page's click handler listens for.
export function savedChipsHtml(list, dataAttr) {
  if (!list.length) return "";
  return (
    '<div class="chips saved-chips" aria-label="Your recent searches"><span class="saved-label">Recent</span>' +
    list.map((v) => '<button type="button" class="chip saved" ' + dataAttr + '="' + esc(v) + '" title="' + esc(v) + '">' + esc(savedLabel(v)) + "</button>").join("") +
    '<button type="button" class="chip saved-clear" data-saved-clear aria-label="Clear recent searches">Clear</button></div>'
  );
}
