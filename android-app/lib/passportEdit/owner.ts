// Owner check: only the wallet that holds name.skr on chain may edit its records.

export type OwnerCheck = { ok: true } | { ok: false; reason: "unclaimed" | "wrapped" | "expired" | "not-owner" | "bad-wallet"; message: string };

const GRACE_MS = 45 * 24 * 60 * 60 * 1000;

export function checkEditOwner(input: {
  domain: string;
  wallet: string;
  owner?: string | null;
  wrapped?: boolean;
  expiresAtMs?: number | null;
  now?: number;
}): OwnerCheck {
  const { domain, wallet } = input;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wallet ?? "")) return { ok: false, reason: "bad-wallet", message: "That isn't a Solana wallet address." };
  if (input.wrapped) {
    return { ok: false, reason: "wrapped", message: `${domain} is wrapped as an NFT. AllDomains only lets you edit records on unwrapped names, so unwrap it on AllDomains first.` };
  }
  if (!input.owner) return { ok: false, reason: "unclaimed", message: `${domain} isn't claimed, so there's nothing to edit.` };
  const exp = input.expiresAtMs ?? 0;
  if (exp && exp + GRACE_MS < (input.now ?? Date.now())) return { ok: false, reason: "expired", message: `${domain} has expired.` };
  if (input.owner !== wallet) {
    return { ok: false, reason: "not-owner", message: `This wallet doesn't own ${domain}. Only the wallet that holds the name can edit it.` };
  }
  return { ok: true };
}
