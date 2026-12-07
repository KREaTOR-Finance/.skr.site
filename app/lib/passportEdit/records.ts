// Passport records that SKR.site can edit, and how each one is checked, stored and shown.
// Shared by the browser and the server. No network access here.

export const EDITABLE_RECORDS = ["Pic", "Twitter", "Github", "Telegram", "Discord", "Email", "Url"] as const;
export type EditableRecord = (typeof EDITABLE_RECORDS)[number];

/** Bytes reserved after the 200-byte header when SKR.site creates a record account. */
export const RECORD_SPACE: Record<EditableRecord, number> = {
  Pic: 200,
  Url: 160,
  Email: 96,
  Twitter: 64,
  Github: 64,
  Telegram: 64,
  Discord: 64,
};

export const RECORD_LABEL: Record<EditableRecord, string> = {
  Pic: "Picture",
  Twitter: "X (Twitter)",
  Github: "GitHub",
  Telegram: "Telegram",
  Discord: "Discord",
  Email: "Email",
  Url: "Profile link",
};

export function isEditableRecord(value: unknown): value is EditableRecord {
  return typeof value === "string" && (EDITABLE_RECORDS as readonly string[]).includes(value);
}

const HANDLE: Partial<Record<EditableRecord, RegExp>> = {
  Twitter: /^[A-Za-z0-9_]{1,15}$/,
  Github: /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/,
  Telegram: /^[A-Za-z][A-Za-z0-9_]{4,31}$/,
  Discord: /^[a-z0-9_.]{2,32}$/,
};

const PROFILE_URL_HOSTS: Record<string, EditableRecord> = {
  "x.com": "Twitter",
  "twitter.com": "Twitter",
  "github.com": "Github",
  "t.me": "Telegram",
};

/** Hosts whose plain profile pages may be shown from the Url record. Hosted sites never are. */
export const PLAIN_PROFILE_HOSTS = [
  "x.com", "twitter.com", "github.com", "t.me", "linkedin.com", "youtube.com", "instagram.com",
  "tiktok.com", "threads.net", "bsky.app", "warpcast.com", "farcaster.xyz", "linktr.ee", "medium.com",
  "substack.com", "twitch.tv", "kick.com", "reddit.com",
];

function stripHandle(record: EditableRecord, raw: string): string {
  let v = raw.trim();
  try {
    if (/^https?:\/\//i.test(v)) {
      const u = new URL(v);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      if (PROFILE_URL_HOSTS[host] === record) v = u.pathname.split("/").filter(Boolean)[0] ?? "";
    }
  } catch {
    // Not a URL: treat as a handle.
  }
  v = v.replace(/^@+/, "");
  return record === "Discord" ? v.toLowerCase() : v;
}

export type CheckResult = { ok: true; value: string } | { ok: false; error: string };

const enc = new TextEncoder();
export const byteLength = (s: string) => enc.encode(s).length;

/** Checks and normalizes what the owner typed. An empty value clears the record. */
export function normalizeRecordInput(record: EditableRecord, raw: string): CheckResult {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, value: "" };
  let value = trimmed;
  const handle = HANDLE[record];
  if (handle) {
    value = stripHandle(record, trimmed);
    if (!handle.test(value)) return { ok: false, error: `That doesn't look like a ${RECORD_LABEL[record]} username.` };
  } else if (record === "Email") {
    if (!/^[^\s@<>"']{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/.test(value)) return { ok: false, error: "That doesn't look like an email address." };
  } else if (record === "Pic") {
    if (!/^(https:\/\/[^\s"'<>]+|ipfs:\/\/[A-Za-z0-9._\-/]+|ar:\/\/[A-Za-z0-9_-]+)$/i.test(value)) {
      return { ok: false, error: "Use a public https:// image link, or an ipfs:// or ar:// link." };
    }
  } else if (record === "Url") {
    if (!plainProfileLink(value)) {
      return { ok: false, error: "Use an https:// link to a profile page (for example x.com, github.com, linktr.ee). Hosted websites aren't shown." };
    }
  }
  if (byteLength(value) > RECORD_SPACE[record]) {
    return { ok: false, error: `${RECORD_LABEL[record]} can be at most ${RECORD_SPACE[record]} characters.` };
  }
  return { ok: true, value };
}

/** A Url record is shown only when it's an https link to a known profile host. */
export function plainProfileLink(value?: string | null): string | undefined {
  if (!value) return undefined;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port) return undefined;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const ok = PLAIN_PROFILE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    return ok ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

export interface SocialLink {
  record: EditableRecord;
  label: string;
  text: string;
  href?: string;
}

/** Turns stored records into handles and links for the Passport. Bad values are skipped, never shown raw. */
export function socialLinks(records: Partial<Record<EditableRecord, string>>): SocialLink[] {
  const out: SocialLink[] = [];
  for (const record of ["Twitter", "Github", "Telegram", "Discord", "Email", "Url"] as const) {
    const raw = records[record];
    if (!raw) continue;
    const checked = normalizeRecordInput(record, raw);
    if (!checked.ok || !checked.value) continue;
    const v = checked.value;
    const label = RECORD_LABEL[record];
    if (record === "Twitter") out.push({ record, label, text: `@${v}`, href: `https://x.com/${v}` });
    else if (record === "Github") out.push({ record, label, text: v, href: `https://github.com/${v}` });
    else if (record === "Telegram") out.push({ record, label, text: `@${v}`, href: `https://t.me/${v}` });
    else if (record === "Discord") out.push({ record, label, text: v });
    else if (record === "Email") out.push({ record, label, text: v, href: `mailto:${v}` });
    else if (record === "Url") {
      const href = plainProfileLink(v);
      if (href) out.push({ record, label, text: new URL(href).hostname.replace(/^www\./, "") + new URL(href).pathname.replace(/\/$/, ""), href });
    }
  }
  return out;
}

/** Record bytes end at the first zero byte (AllDomains values aren't null-terminated, but cleared ones are zeros). */
export function decodeRecordValue(data?: Uint8Array | null): string | undefined {
  if (!data?.length) return undefined;
  let end = data.indexOf(0);
  if (end < 0) end = data.length;
  const value = new TextDecoder().decode(data.subarray(0, end)).trim();
  return value || undefined;
}
