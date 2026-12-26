// Host a meetup: the plain rules every event must pass. Pure, shared by the server, the website and the app
// (the app keeps an identical copy in lib/meetups/). No network access here.

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** First path segments that already mean something on skr.site, so they can never be an event slug. */
export const RESERVED_SLUGS = new Set([
  "api", "m", "e", "resolve", "reverse", "scan", "burn", "passport", "privacy", "terms", "safety", "support", "quantum",
  "seeker", "meetups", "meetup", "events", "event", "new", "create", "host", "admin", "login", "wallet", "edit", "settings",
  "brand", "fonts", "_next", "well-known", "favicon", "icon", "robots", "sitemap", "static", "public", "app", "download",
]);

/**
 * Names community events may not use, in the title, the slug or the place. Only events SKR.site reviews may carry these,
 * so nobody can borrow a big name to look official. Matching ignores case, spaces and punctuation.
 */
export const RESERVED_NAMES = [
  "breakpoint", "solana foundation", "solana mobile", "solana labs", "solanafoundation", "solanamobile", "solana official",
  "official solana", "seeker official", "saga official", "superteam", "colosseum", "solana hacker house", "solana accelerate",
  "skr.site official", "skr official", "skr site team",
];

const squash = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

/** The reserved name a text uses, or null. */
export function reservedNameIn(text: string): string | null {
  const t = squash(text);
  if (!t) return null;
  for (const name of RESERVED_NAMES) if (t.includes(squash(name))) return name;
  return null;
}

export const LIMITS = { title: 60, place: 80, about: 280, link: 120, links: 2, flyer: 200, capMin: 2, capMax: 500 };

export interface EventDraft {
  title: string;
  slug: string;
  /** Unix seconds. */
  starts: number;
  ends: number;
  cap: number;
  online: boolean;
  place: string;
  about: string;
  links: string[];
  flyer: string;
}

export function slugify(title: string): string {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

/** https only, no credentials in the URL, no raw IPs. Returns the cleaned URL or null. */
export function cleanLink(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname.includes("[") || !u.hostname.includes(".")) return null;
  const out = u.toString();
  return out.length <= LIMITS.link ? out : null;
}

/** The real domain a link goes to, shown next to every outbound link. */
export function linkDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// ---------- online meetups: where guests join ----------
// The host's "Where" link is stored as the event's first link. The kind is read back from the link itself,
// so the on-chain record stays the same.

export type WhereKind = "space" | "x" | "discord" | "cherry" | "other";

export const WHERE_CHOICES: { kind: WhereKind; label: string; placeholder: string }[] = [
  { kind: "space", label: "X Space", placeholder: "https://x.com/i/spaces/…" },
  { kind: "x", label: "X post or community", placeholder: "https://x.com/…" },
  { kind: "discord", label: "Discord", placeholder: "https://discord.gg/…" },
  { kind: "other", label: "Another link", placeholder: "https://…" },
];

const X_HOSTS = new Set(["x.com", "twitter.com", "mobile.x.com", "mobile.twitter.com"]);
const DISCORD_HOSTS = new Set(["discord.gg", "discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com"]);
const CHERRY_HOSTS = new Set(["chat.cherry.fun"]);

/** What kind of online place a link leads to, judged only by its real domain and path. */
export function whereKindOf(url: string): WhereKind {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "other";
  }
  if (u.protocol !== "https:") return "other";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (X_HOSTS.has(host)) return /^\/i\/spaces(\/|$)/i.test(u.pathname) ? "space" : "x";
  if (DISCORD_HOSTS.has(host)) return "discord";
  if (CHERRY_HOSTS.has(host)) return "cherry";
  return "other";
}

/** The link guests join at an online event: the first link, if it is a safe https link. */
export function joinLinkOf(e: { online: boolean; links: string[] }): string | null {
  if (!e.online || !e.links.length) return null;
  return cleanLink(e.links[0]);
}

/** The "where" line on an online event page, read from the first link (the host's Where link). */
export function onlineWhereLine(e: { online: boolean; links: string[] }): string {
  const join = joinLinkOf(e);
  if (!join) return "Online";
  const k = whereKindOf(join);
  if (k === "space") return "Online · X Space";
  if (k === "x") return "Online · X";
  if (k === "discord") return "Online · Discord";
  if (k === "cherry") return "Online · Cherry";
  const d = linkDomain(join);
  return d ? "Online · " + d : "Online";
}

/** Button text for the join link. */
export function joinLabel(url: string): string {
  const k = whereKindOf(url);
  if (k === "space") return "Join the Space";
  if (k === "x") return "Join on X";
  if (k === "discord") return "Join on Discord";
  if (k === "cherry") return "Join on Cherry";
  const d = linkDomain(url);
  return d ? "Join on " + d : "Join online";
}

/** Loose check that a pasted Where link matches the chosen kind. "Another link" accepts any safe https link. */
export function whereProblem(kind: WhereKind, raw: string): string | null {
  const v = raw.trim();
  if (!v || kind === "other") return null;
  const link = cleanLink(v);
  if (!link) return null; // the general https check reports this
  const got = whereKindOf(link);
  if (kind === "space") {
    if (got === "space") return null;
    if (got === "x") return "That X link isn't a Space. Paste the Space link (x.com/i/spaces/…), or pick \"X post or community\".";
    return "An X Space link is on x.com, like https://x.com/i/spaces/…";
  }
  if (kind === "x" && got !== "x" && got !== "space") return "An X link is on x.com or twitter.com.";
  if (kind === "discord" && got !== "discord") return "A Discord link is on discord.gg or discord.com.";
  if (kind === "cherry" && got !== "cherry") return "A Cherry room link is on chat.cherry.fun, like https://chat.cherry.fun/@seekerclub.";
  return null;
}

/** Links to store for an online event: the Where link first, then one extra link. */
export function onlineLinks(where: string, extra: string): string[] {
  const w = where.trim();
  const x = extra.trim();
  return w ? [w, x].filter(Boolean) : [x].filter(Boolean);
}

/** Flyer: an https image link, or ipfs:// / ar://, the same kinds the Passport picture accepts. */
export function cleanFlyer(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  if (/^ipfs:\/\/[a-zA-Z0-9]{20,100}(\/[\w.-]{1,60})?$/.test(v)) return v;
  if (/^ar:\/\/[\w-]{43}$/.test(v)) return v;
  const link = cleanLink(v);
  return link && link.length <= LIMITS.flyer ? link : null;
}

/** Turns a stored flyer value into an https URL a browser or the app can load. */
export function flyerUrl(flyer: string): string | null {
  if (!flyer) return null;
  if (flyer.startsWith("ipfs://")) return `https://ipfs.io/ipfs/${flyer.slice(7)}`;
  if (flyer.startsWith("ar://")) return `https://arweave.net/${flyer.slice(5)}`;
  return flyer.startsWith("https://") ? flyer : null;
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Every problem with a draft, in plain words. Empty means it can be published. */
export function draftProblems(d: EventDraft, nowSec = Math.floor(Date.now() / 1000)): string[] {
  const out: string[] = [];
  const title = d.title.trim();
  if (title.length < 3) out.push("Give the event a name (3 characters or more).");
  if (title.length > LIMITS.title) out.push(`Keep the name under ${LIMITS.title} characters.`);
  if (!SLUG_RE.test(d.slug)) out.push("The link name can use a-z, 0-9 and dashes, 3 to 40 characters.");
  if (RESERVED_SLUGS.has(d.slug)) out.push("That link name is taken by skr.site. Pick another.");
  const reserved = reservedNameIn(title) || reservedNameIn(d.slug.replace(/-/g, " ")) || reservedNameIn(d.place) || reservedNameIn(d.about);
  if (reserved) out.push(`Community events can't use "${reserved}". Only reviewed events can.`);
  if (!Number.isSafeInteger(d.starts) || d.starts < nowSec - 3600) out.push("Pick a start time in the future.");
  if (d.starts > nowSec + 366 * 86400) out.push("Pick a start within the next year.");
  if (!Number.isSafeInteger(d.ends) || d.ends <= d.starts) out.push("The end has to be after the start.");
  if (d.ends - d.starts > 3 * 86400) out.push("Events can last up to 3 days.");
  if (!Number.isInteger(d.cap) || d.cap < LIMITS.capMin || d.cap > LIMITS.capMax) out.push(`Spots must be between ${LIMITS.capMin} and ${LIMITS.capMax}.`);
  if (!d.online && d.place.trim().length < 2) out.push("Add a city or venue.");
  if (bytes(d.place) > LIMITS.place) out.push("The place is too long.");
  if (bytes(d.about) > LIMITS.about) out.push(`Keep the description under ${LIMITS.about} characters.`);
  if (d.links.length > LIMITS.links) out.push(`Up to ${LIMITS.links} links.`);
  for (const l of d.links) if (!cleanLink(l)) out.push("Links must be full https:// addresses.");
  if (cleanFlyer(d.flyer) === null) out.push("The flyer must be an https:// image link, ipfs:// or ar://.");
  return out;
}

/** Trims and normalises a draft before it is checked and written. */
export function normalizeDraft(d: EventDraft): EventDraft {
  return {
    title: d.title.trim().replace(/\s+/g, " "),
    slug: d.slug.trim().toLowerCase(),
    starts: Math.floor(Number(d.starts)),
    ends: Math.floor(Number(d.ends)),
    cap: Math.floor(Number(d.cap)),
    online: Boolean(d.online),
    place: d.place.trim().replace(/\s+/g, " "),
    about: d.about.trim(),
    links: d.links.map((l) => l.trim()).filter(Boolean).map((l) => cleanLink(l) ?? l),
    flyer: cleanFlyer(d.flyer) ?? d.flyer.trim(),
  };
}

/** Check-in opens 2 hours before the start and closes 3 hours after the end. */
export const CHECKIN_EARLY_SEC = 2 * 3600;
export const CHECKIN_LATE_SEC = 3 * 3600;
export function checkInOpen(starts: number, ends: number, nowSec = Math.floor(Date.now() / 1000)): boolean {
  return nowSec >= starts - CHECKIN_EARLY_SEC && nowSec <= ends + CHECKIN_LATE_SEC;
}
