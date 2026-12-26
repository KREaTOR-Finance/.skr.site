// Memo checks for SeekerScan. Memos are text that anyone can write into a transaction, and a sender can
// attach other wallets as read-only accounts so the memo shows up in their history. Nothing here trusts
// memo text: it is only ever shown back as plain text, never as a link.

import { base58Decode } from "./base58.js";

export const MEMO_PROGRAMS = new Set([
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
  "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
]);
// Plumbing that can ride along with a memo without doing anything else.
const MEMO_COMPANIONS = new Set(["ComputeBudget111111111111111111111111111111"]);

const MAX_MEMO_CHARS = 600;

function decodeData(data) {
  if (!data) return "";
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(base58Decode(data));
  } catch {
    return "";
  }
}

// Make memo text safe to display: drop control and direction-override characters that could hide or
// reorder text, collapse odd line endings, and cap the length. HTML escaping is the UI's job.
export function cleanMemo(text) {
  let s = String(text ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (s.length > MAX_MEMO_CHARS) s = s.slice(0, MAX_MEMO_CHARS) + "…";
  return s;
}

function memoTextOf(ix) {
  if (typeof ix._memo === "string") return ix._memo;
  if (typeof ix.parsed === "string") return ix.parsed;
  return decodeData(ix.data);
}

function allIx(tx) {
  const out = [];
  for (const ix of tx.instructions || []) {
    out.push(ix);
    for (const inner of ix.innerInstructions || []) out.push(inner);
  }
  return out;
}

// Memo-only: every instruction is a memo (or Compute Budget), and at least one is a memo.
// Token and System instructions are NOT allowed, even though those programs are otherwise "infra":
// an approval or a delegate change moves no balance but changes permissions.
export function memoOnly(tx) {
  const ixs = allIx(tx);
  if (!ixs.length) return null;
  const memos = [];
  for (const ix of ixs) {
    if (MEMO_PROGRAMS.has(ix.programId)) memos.push(ix);
    else if (!MEMO_COMPANIONS.has(ix.programId)) return null;
  }
  if (!memos.length) return null;
  const text = cleanMemo(memos.map(memoTextOf).filter(Boolean).join("\n"));
  return { text };
}

// Undo common disguises: full-width characters, "hxxp", "example[.]com", "example dot com".
function normalizeForLinks(text) {
  return String(text)
    .normalize("NFKC")
    .replace(/h[x*]{2}p(s?)/gi, "http$1")
    .replace(/\s*(?:\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\[dot\]|\(dot\))\s*/gi, ".")
    .replace(/\s+dot\s+/gi, ".");
}

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
const BARE_DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|app|xyz|site|online|live|top|vip|club|info|link|me|co|cc|gg|fi|dev|page|shop|store|pro|fun|icu|cfd|sbs|bond|lol|space|website|cloud|one|ly|to|ai|ws|pw|biz|us|uk|cn|ru|tk|ml|ga|cf|in|tv|mobi|asia|world|today|click|digital|network|tech|support|help|center|zone|chat|social|exchange|finance)\b(?:\/[^\s<>"']*)?/gi;

export function findLinks(text) {
  const n = normalizeForLinks(text);
  const found = [...(n.match(URL_RE) || [])];
  const rest = n.replace(URL_RE, " ");
  found.push(...(rest.match(BARE_DOMAIN_RE) || []));
  return found;
}

// Bait words used by memo spam, plus close variants. Matching is a pattern, never proof.
const BAIT_EN = /\b(?:recover(?:y|ies|ed|ing)?|restor(?:e|ed|es|ing|ation)|claims?|claimed|claiming|airdrops?|re-?activat(?:e|ed|ion)|verif(?:y|ication)|rewards?|bonus(?:es)?|refunds?|compensat(?:e|ion)|unlock(?:ed)?|eligib(?:le|ility)|giveaway)\b/i;
const BAIT_ZH = /(恢复|恢復|补发|補發|补發|補发|领取|領取|空投|找回|解冻|解凍|补偿|補償|返还|返還)/;

export function hasBait(text) {
  const n = String(text).normalize("NFKC");
  return BAIT_EN.test(n) || BAIT_ZH.test(n);
}

export function signersOf(tx) {
  if (Array.isArray(tx._signers) && tx._signers.length) return tx._signers;
  return tx.feePayer ? [tx.feePayer] : [];
}

// Accounts that are programs or chain plumbing, never a wallet someone could target.
const NON_WALLET = new Set([
  ...MEMO_PROGRAMS,
  ...MEMO_COMPANIONS,
  "11111111111111111111111111111111",
  "AddressLookupTab1e1111111111111111111111111",
  "Ed25519SigVerify111111111111111111111111111",
  "KeccakSecp256k11111111111111111111111111111",
]);

// Wallets attached to the transaction that did not sign it: the memo-spam blast pattern, where a sender
// lists other wallets read-only so the memo shows up in their histories.
export function attachedWallets(tx) {
  const signers = new Set(signersOf(tx));
  const programs = new Set(NON_WALLET);
  const walk = (ixs) => {
    for (const ix of ixs || []) {
      if (ix.programId) programs.add(ix.programId);
      walk(ix.innerInstructions);
    }
  };
  walk(tx.instructions);
  const keys = (tx.accountData || []).map((a) => a.account).filter(Boolean);
  return [...new Set(keys)].filter((k) => !signers.has(k) && !programs.has(k) && !/^Sysvar/.test(k));
}
