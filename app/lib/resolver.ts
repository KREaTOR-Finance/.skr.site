import { Connection, PublicKey } from "@solana/web3.js";
import { address } from "@solana/kit";
import { getPrimarySkrDomain, getSkrDomains, resolveSkrDomain as resolveWithSkrDomain } from "@solana-mobile/skr-domain";
import { findNameHouse, findNftRecord, findTldHouse, getDomainKey, getMintOwner, NameRecordHeader, NftRecord } from "@onsol/tldparser";
import { normalizeSkrLabel, SKR_LABEL_MAX } from "./host";
import { heliusUrl, withConnection, withKitRpc } from "./serverRpc";
import { TTL, ttlCached } from "./ttlCache";
import { publicProfileUrl } from "./profileUrl";

// Pic is the only record the Passport reads. tldparser stays only for this, and as a silent fallback.
const RECORDS_TO_READ = ["pic", "Pic"] as const;

export type ResolverStatus = "published" | "empty" | "invalid" | "error";
export type PictureStatus = "ok" | "missing" | "unsupported";

export interface ForwardResolution {
  status: ResolverStatus;
  domain: string;
  label: string;
  owner?: string;
  picture?: string;
  pictureStatus?: PictureStatus;
  expiresAt?: number | null;
  wrapped?: boolean;
  message?: string;
}

export interface ReverseResolution {
  status: "found" | "empty" | "invalid" | "error";
  wallet: string;
  domain?: string;
  profileUrl?: string;
  domains: string[];
  message?: string;
}

function trimRecordValue(data?: Buffer): string | undefined {
  if (!data?.length) return undefined;
  const end = data.indexOf(0);
  const value = (end >= 0 ? data.subarray(0, end) : data).toString("utf8").trim();
  return value || undefined;
}

export function isSolanaPubkey(input: string): boolean {
  const value = input.trim();
  if (!value) return false;
  try {
    const key = new PublicKey(value);
    return key.toBase58() === value || key.toBase58().toLowerCase() === value.toLowerCase();
  } catch {
    return false;
  }
}

export function normalizeSkrDomain(input: string): { label: string; domain: string } | null {
  if (isSolanaPubkey(input)) return null;
  const label = normalizeSkrLabel(input);
  if (!label) return null;
  return { label, domain: `${label}.skr` };
}

export { publicProfileUrl };

/** AllDomains default grace after expiry, as used by @onsol/tldparser NameRecordHeader. */
export const NAME_GRACE_MS = 45 * 24 * 60 * 60 * 1000;
const NAME_OWNER_OFFSET = 8 + 32; // discriminator + parentName

export const IPFS_GATEWAY = "https://ipfs.io/ipfs/";
export const ARWEAVE_GATEWAY = "https://arweave.net/";

function ipfsCid(value: string): string | undefined {
  const proto = value.match(/^ipfs:\/\/(?:ipfs\/)?([A-Za-z0-9._\-\/]+)$/i);
  if (proto) return proto[1].replace(/^\/+/, "");
  if (/^Qm[1-9A-HJ-NP-Za-km-z]{44,}$/.test(value) || /^bafy[a-z0-9]+$/i.test(value)) return value;
  return undefined;
}

function arweaveId(value: string): string | undefined {
  const proto = value.match(/^ar(?:weave|wv)?:\/\/([A-Za-z0-9_-]+)$/i);
  return proto?.[1];
}

/** Safe Passport picture: https, ipfs://, and ar:// (via public gateways). http and data URIs are rejected. */
export function publicHttpsImage(url?: string | null): { picture?: string; pictureStatus: PictureStatus } {
  const value = (url ?? "").trim();
  if (!value) return { pictureStatus: "missing" };
  if (/^(https?:\/\/|data:|javascript:|blob:)/i.test(value) && !/^https:\/\//i.test(value)) {
    return { pictureStatus: "unsupported" };
  }
  if (/^https:\/\//i.test(value)) return { picture: value, pictureStatus: "ok" };
  const ipfs = ipfsCid(value);
  if (ipfs) return { picture: `${IPFS_GATEWAY}${ipfs}`, pictureStatus: "ok" };
  const ar = arweaveId(value);
  if (ar) return { picture: `${ARWEAVE_GATEWAY}${ar}`, pictureStatus: "ok" };
  return { pictureStatus: "unsupported" };
}

/** PDA that owns a .skr name account while the name is wrapped as an AllDomains NFT. */
export function skrNftRecordPda(nameAccount: PublicKey): PublicKey {
  const [tldHouse] = findTldHouse(".skr");
  const [nameHouse] = findNameHouse(tldHouse);
  const [nftRecord] = findNftRecord(nameAccount, nameHouse);
  return nftRecord;
}

export function isWrappedNameOwner(rawOwner: string, nameAccount: PublicKey): boolean {
  return rawOwner === skrNftRecordPda(nameAccount).toBase58();
}

async function dasAssetOwner(mint: string): Promise<string | undefined> {
  const url = heliusUrl();
  if (!url) return undefined;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAsset", params: { id: mint } }),
    });
    if (!res.ok) return undefined;
    const data = await res.json() as { result?: { ownership?: { owner?: string } } };
    const owner = data?.result?.ownership?.owner;
    return owner || undefined;
  } catch {
    return undefined;
  }
}

/** If the name account owner is the wrap PDA, resolve the NFT holder wallet. */
export async function resolveWrappedHolder(
  connection: Connection,
  nameAccount: PublicKey,
  rawOwner: string,
): Promise<{ owner?: string; wrapped: boolean }> {
  if (!isWrappedNameOwner(rawOwner, nameAccount)) {
    return { owner: rawOwner, wrapped: false };
  }
  try {
    const holder = await getMintOwner(connection, skrNftRecordPda(nameAccount));
    if (holder) return { owner: holder.toBase58(), wrapped: true };
  } catch {
    // Fall through to DAS.
  }
  try {
    const rec = await NftRecord.fromAccountAddress(connection, skrNftRecordPda(nameAccount));
    const mint = rec?.nftMintAccount?.toBase58();
    if (mint) {
      const dasOwner = await dasAssetOwner(mint);
      if (dasOwner) return { owner: dasOwner, wrapped: true };
    }
  } catch {
    // Still wrapped; holder unknown.
  }
  return { wrapped: true };
}

/** Silent guard: a name only counts as expired when expiresAt is set (nonzero) and its grace period has passed. */
export function classifyNameAccount(input: {
  accountExists: boolean;
  owner?: string | null;
  expiresAtMs?: number | null;
  now?: number;
}): { kind: "unclaimed" | "passport" | "expired"; renewalWindow?: boolean } {
  if (!input.accountExists) return { kind: "unclaimed" };
  const now = input.now ?? Date.now();
  const expiresAtMs = input.expiresAtMs ?? 0;
  const neverExpires = !expiresAtMs;
  if (!neverExpires && expiresAtMs + NAME_GRACE_MS < now) return { kind: "expired" };
  if (!input.owner) return { kind: "unclaimed" };
  return { kind: "passport", renewalWindow: !neverExpires && expiresAtMs < now };
}

function rawOwnerFromAccountData(data: Buffer): string | undefined {
  if (data.length < NAME_OWNER_OFFSET + 32) return undefined;
  try {
    const key = new PublicKey(data.subarray(NAME_OWNER_OFFSET, NAME_OWNER_OFFSET + 32));
    if (PublicKey.default.equals(key)) return undefined;
    return key.toBase58();
  } catch {
    return undefined;
  }
}

/** Claimed names get a Passport. Anything with no current owner is shown as not claimed. */
export function wildcardKind(result: { status: ResolverStatus; owner?: string }): "passport" | "unclaimed" | "error" {
  if (result.owner) return "passport";
  if (result.status === "error" || result.status === "invalid") return "error";
  return "unclaimed";
}

const WRAPPED_MESSAGE = /wrapped as an NFT|NFT-wrapped/i;

/** Pic record: one batched read for both spellings. */
async function readPicRecord(connection: Connection, domain: string): Promise<string | undefined> {
  const keys = await Promise.all(RECORDS_TO_READ.map(async (record) => (await getDomainKey(`${record}.${domain}`, true)).pubkey));
  const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
  for (const info of infos) {
    if (!info) continue;
    try {
      const value = trimRecordValue(NameRecordHeader.fromAccountInfo(info).data);
      if (value) return value;
    } catch {
      // Unreadable record: treat as no picture.
    }
  }
  return undefined;
}

interface OwnerLookup {
  owner?: string;
  wrapped: boolean;
  expiresAtMs: number;
  nameAccount?: PublicKey;
}

/** Silent fallback for wrapped names (the official package does not read them). */
async function legacyOwnerLookup(connection: Connection, domain: string): Promise<OwnerLookup | null> {
  const domainKey = await getDomainKey(domain);
  const info = await connection.getAccountInfo(domainKey.pubkey, "confirmed");
  if (!info) return null;
  const header = NameRecordHeader.fromAccountInfo(info);
  const rawOwner = rawOwnerFromAccountData(Buffer.from(info.data));
  const expiresAtMs = header.expiresAt instanceof Date ? header.expiresAt.getTime() : 0;
  const life = classifyNameAccount({ accountExists: true, owner: rawOwner, expiresAtMs });
  if (life.kind !== "passport" || !rawOwner) return null;
  const wrap = await resolveWrappedHolder(connection, domainKey.pubkey, rawOwner);
  return { owner: wrap.owner, wrapped: wrap.wrapped, expiresAtMs, nameAccount: domainKey.pubkey };
}

async function resolveFresh(normalized: { label: string; domain: string }): Promise<ForwardResolution> {
  const unclaimed: ForwardResolution = { status: "empty", ...normalized, message: "This .skr isn't claimed yet." };

  // 1) Official package: one getAccountInfo.
  const official = await withKitRpc(async (rpc) => {
    try {
      return { ok: true as const, value: await resolveWithSkrDomain(rpc, normalized.label) };
    } catch (error) {
      if (error instanceof Error && WRAPPED_MESSAGE.test(error.message)) return { ok: false as const };
      throw error;
    }
  });

  let owner: string | undefined;
  let wrapped = false;
  let expiresAtMs = 0;
  if (official.ok) {
    if (!official.value) return unclaimed;
    owner = official.value.owner;
    expiresAtMs = official.value.expiresAt ? Number(official.value.expiresAt) * 1000 : 0;
  } else {
    // 2) Wrapped name: silent fallback through AllDomains' own wrap records.
    const legacy = await withConnection((connection) => legacyOwnerLookup(connection, normalized.domain));
    if (!legacy) return unclaimed;
    wrapped = legacy.wrapped;
    expiresAtMs = legacy.expiresAtMs;
    if (!legacy.owner) {
      return {
        status: "error",
        ...normalized,
        wrapped: true,
        message: "We couldn't read this name's holder right now. Please try again in a moment.",
      };
    }
    owner = legacy.owner;
  }

  const pictureRaw = await withConnection((connection) => readPicRecord(connection, normalized.domain)).catch(() => undefined);
  const image = publicHttpsImage(pictureRaw);
  return {
    status: "published",
    ...normalized,
    owner,
    picture: image.picture,
    pictureStatus: image.pictureStatus,
    expiresAt: expiresAtMs || null,
    wrapped,
  };
}

export async function resolveSkrDomain(input: string): Promise<ForwardResolution> {
  const normalized = normalizeSkrDomain(input);
  if (!normalized) {
    return {
      status: "invalid",
      label: input,
      domain: input,
      message: `That isn't a valid .skr name. Names use letters, numbers and hyphens, and can be up to ${SKR_LABEL_MAX} characters.`,
    };
  }
  try {
    return await ttlCached(`name:${normalized.label}`, TTL.name, () => resolveFresh(normalized));
  } catch {
    return {
      status: "error",
      ...normalized,
      message: "We couldn't reach the Solana name records. Please try again in a moment.",
    };
  }
}

/** Primary .skr name of a wallet via the official package, plus the names it holds. */
export async function reverseResolveWallet(input: string): Promise<ReverseResolution> {
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(input.trim());
  } catch {
    return {
      status: "invalid",
      wallet: input,
      domains: [],
      message: "That doesn't look like a Solana wallet address.",
    };
  }
  const base58 = wallet.toBase58();
  try {
    const result = await ttlCached(`reverse:${base58}`, TTL.name, () =>
      withKitRpc(async (rpc) => {
        const primary = await getPrimarySkrDomain(rpc, address(base58));
        // The full list uses a heavier lookup, so it only runs when there is no primary name.
        const domains = primary ? [primary] : await getSkrDomains(rpc, address(base58));
        return { primary: primary ?? domains[0] ?? null, domains };
      }),
    );
    if (!result.primary) {
      return { status: "empty", wallet: base58, domains: [], message: "No .skr name was found for this wallet yet." };
    }
    return {
      status: "found",
      wallet: base58,
      domain: result.primary,
      profileUrl: publicProfileUrl(result.primary),
      domains: result.domains,
    };
  } catch {
    return {
      status: "error",
      wallet: base58,
      domains: [],
      message: "We couldn't complete the wallet lookup. Please try again in a moment.",
    };
  }
}
