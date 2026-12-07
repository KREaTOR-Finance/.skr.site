import { Connection, PublicKey } from "@solana/web3.js";
import { findNameHouse, findNftRecord, findTldHouse, getDomainKey, getMintOwner, NameRecordHeader, NftRecord, TldParser } from "@onsol/tldparser";
import { normalizeSkrLabel, SKR_LABEL_MAX } from "./host";

const DEFAULT_RPC_URL = "https://api.mainnet-beta.solana.com";
const RECORDS_TO_READ = ["url", "Url", "template", "IPFS", "ARWV", "pic", "Pic"] as const;

export type ResolverStatus = "published" | "empty" | "invalid" | "expired" | "error";
export type PictureStatus = "ok" | "missing" | "unsupported";

export interface ForwardResolution {
  status: ResolverStatus;
  domain: string;
  label: string;
  owner?: string;
  url?: string;
  template?: string;
  ipfs?: string;
  arweave?: string;
  picture?: string;
  pictureStatus?: PictureStatus;
  expiresAt?: number | null;
  renewalWindow?: boolean;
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

function normalizeRpcUrlList(): string[] {
  const configured = [process.env.SOLANA_RPC_URLS, process.env.NEXT_PUBLIC_SOLANA_RPC_URLS]
    .flatMap((value) => (value ?? "").split(","))
    .map((v) => v.trim())
    .filter(Boolean);
  return Array.from(new Set([...configured, DEFAULT_RPC_URL]));
}

async function withRpc<T>(operation: (connection: Connection) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (const url of normalizeRpcUrlList()) {
    try {
      return await operation(new Connection(url, "confirmed"));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Solana lookup unavailable");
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

export function publicProfileUrl(domain: string): string {
  return `https://${domain.replace(/\.skr$/, "")}.skr.site`;
}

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
  const key = (process.env.HELIUS_API_KEY || "").trim();
  const fromList = (process.env.SOLANA_RPC_URLS || "")
    .split(",")
    .map((u) => u.trim())
    .find((u) => u.includes("helius-rpc.com"));
  const url = fromList || (key ? `https://mainnet.helius-rpc.com/?api-key=${key}` : "");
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

/** Claimed names get a Passport, whether or not they once published a URL record. */
export function wildcardKind(result: { status: ResolverStatus; owner?: string }): "passport" | "unclaimed" | "expired" | "error" {
  if (result.status === "expired") return "expired";
  if (result.owner) return "passport";
  if (result.status === "error" || result.status === "invalid") return "error";
  return "unclaimed";
}

async function readRecord(connection: Connection, domain: string, record: string): Promise<string | undefined> {
  const { pubkey } = await getDomainKey(`${record}.${domain}`, true);
  const accountInfo = await connection.getAccountInfo(pubkey, "confirmed");
  if (!accountInfo) return undefined;
  const nameRecord = NameRecordHeader.fromAccountInfo(accountInfo);
  return trimRecordValue(nameRecord.data);
}

function preferRecord(records: Record<string, string | undefined>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (records[key]) return records[key];
  }
  return undefined;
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
    return await withRpc(async (connection) => {
      const domainKey = await getDomainKey(normalized.domain);
      const accountInfo = await connection.getAccountInfo(domainKey.pubkey, "confirmed");
      if (!accountInfo) {
        return {
          status: "empty",
          ...normalized,
          message: "This .skr isn't claimed yet.",
        };
      }

      // Read the owner from the account bytes so a library expiry quirk cannot hide a live holder.
      // The Passport always follows the wallet that currently owns the name on AllDomains.
      const header = NameRecordHeader.fromAccountInfo(accountInfo);
      const rawOwner = rawOwnerFromAccountData(Buffer.from(accountInfo.data));
      const expiresAtMs = header.expiresAt instanceof Date ? header.expiresAt.getTime() : 0;
      const life = classifyNameAccount({ accountExists: true, owner: rawOwner, expiresAtMs });
      if (life.kind === "expired") {
        return {
          status: "expired",
          ...normalized,
          expiresAt: expiresAtMs,
          message: "This .skr has expired. If it was yours, renew it on AllDomains.",
        };
      }
      if (life.kind !== "passport" || !rawOwner) {
        return {
          status: "empty",
          ...normalized,
          expiresAt: expiresAtMs || null,
          message: "This .skr isn't claimed yet.",
        };
      }

      const wrap = await resolveWrappedHolder(connection, domainKey.pubkey, rawOwner);
      if (wrap.wrapped && !wrap.owner) {
        return {
          status: "error",
          ...normalized,
          wrapped: true,
          expiresAt: expiresAtMs || null,
          message: "This name is wrapped as an NFT, but we couldn't read who holds it right now. Try again, or unwrap it on AllDomains.",
        };
      }
      const owner = wrap.owner || rawOwner;

      const pairs = await Promise.all(RECORDS_TO_READ.map(async (record) => [record, await readRecord(connection, normalized.domain, record)] as const));
      const records = Object.fromEntries(pairs);
      const url = preferRecord(records, "url", "Url");
      const pictureRaw = preferRecord(records, "pic", "Pic");
      const image = publicHttpsImage(pictureRaw);

      return {
        status: url ? "published" : "empty",
        ...normalized,
        owner,
        url,
        template: records.template,
        ipfs: records.IPFS,
        arweave: records.ARWV,
        picture: image.picture,
        pictureStatus: image.pictureStatus,
        expiresAt: expiresAtMs || null,
        renewalWindow: life.renewalWindow,
        wrapped: wrap.wrapped,
      };
    });
  } catch {
    return {
      status: "error",
      ...normalized,
      message: "We could not reach the Solana name records. Please try again in a moment.",
    };
  }
}

export async function reverseResolveWallet(input: string): Promise<ReverseResolution> {
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(input.trim());
  } catch {
    return {
      status: "invalid",
      wallet: input,
      domains: [],
      message: "That does not look like a Solana wallet address.",
    };
  }

  try {
    return await withRpc(async (connection) => {
      const parser = new TldParser(connection);
      const fromTld = await parser.getParsedAllUserDomainsFromTld(wallet, "skr").catch(() => []);
      const allDomains = fromTld.length
        ? fromTld
        : await parser.getParsedAllUserDomains(wallet).catch(() => []);
      const domains = [...new Set(
        allDomains.map((entry) => entry.domain).filter((domain) => domain.endsWith(".skr")),
      )].sort();

      let primary = domains[0];
      try {
        const mainDomain = await parser.getMainDomain(wallet);
        if (mainDomain?.domain && mainDomain?.tld) {
          const candidate = `${mainDomain.domain}${mainDomain.tld.startsWith(".") ? mainDomain.tld : `.${mainDomain.tld}`}`;
          if (candidate.endsWith(".skr")) primary = candidate;
        }
      } catch {
        // If no primary is set, the owned .skr list is still useful for lookup.
      }

      if (!primary) {
        return {
          status: "empty",
          wallet: wallet.toBase58(),
          domains: [],
          message: "No .skr name was found for this wallet yet.",
        };
      }

      return {
        status: "found",
        wallet: wallet.toBase58(),
        domain: primary,
        profileUrl: publicProfileUrl(primary),
        domains,
      };
    });
  } catch {
    return {
      status: "error",
      wallet: wallet.toBase58(),
      domains: [],
      message: "We could not complete the wallet lookup. Please try again in a moment.",
    };
  }
}
