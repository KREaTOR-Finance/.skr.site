// Shared with the website (skr-v1/app/lib/meetups/codes.ts). Keep the two copies identical.
// Host a meetup: door codes. Pure, shared by the server, the website and the app (identical copy in the app).
// The host's device holds a door key for its event (given only to the host). From it, the device draws:
//   - in person: a code that changes every 30 seconds, shown as a QR and as text on the host's door screen
//   - online: one fixed check-in code the host reads out in the call
// The server re-derives the same codes from its own secret, so a screenshot of an old QR stops working.
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";

export const WINDOW_MS = 30_000;
/** A QR code is accepted for its own 30 seconds and the 30 before, to allow for slow scans. */
export const WINDOW_GRACE = 1;
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function mac(keyHex: string, msg: string): Uint8Array {
  const k = new Uint8Array((keyHex.match(/../g) ?? []).map((h) => parseInt(h, 16)));
  return hmac(sha256, k, new TextEncoder().encode(msg));
}
function toCode(bytes: Uint8Array, n: number): string {
  let out = "";
  for (let i = 0; i < n; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** Server only: the door key for one event record. */
export function doorKeyFor(serverSecretHex: string, eventAddress: string): string {
  return hex(mac(serverSecretHex, `door:${eventAddress}`));
}
export const currentWindow = (nowMs = Date.now()) => Math.floor(nowMs / WINDOW_MS);
export function qrCode(doorKey: string, window: number): string {
  return toCode(mac(doorKey, `qr:${window}`), 8);
}
export function onlineCode(doorKey: string): string {
  return toCode(mac(doorKey, "online"), 6);
}
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Checks a code the guest brought. In person: the rotating QR code. Online: the fixed code. */
export function verifyCode(doorKey: string, online: boolean, rawCode: string, nowMs = Date.now()): { ok: true; method: "qr" | "code" } | { ok: false; reason: string } {
  const code = normalizeCode(rawCode);
  if (!code) return { ok: false, reason: "Enter the check-in code from the host." };
  if (online) return code === onlineCode(doorKey) ? { ok: true, method: "code" } : { ok: false, reason: "That code doesn't match. Ask the host for the check-in code." };
  const w = currentWindow(nowMs);
  for (let i = 0; i <= WINDOW_GRACE; i++) if (code === qrCode(doorKey, w - i)) return { ok: true, method: "qr" };
  return { ok: false, reason: "That door code has expired. Scan the host's screen again." };
}
