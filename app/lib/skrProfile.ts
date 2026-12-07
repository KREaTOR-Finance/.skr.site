import { Connection, PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { SKR_MINT } from "./sharedSpec";
import { checkSgt, type SgtStatus } from "./sgt";
import { withConnection } from "./serverRpc";
import { TTL, ttlCached } from "./ttlCache";

const TOKEN_ACCOUNT_AMOUNT_OFFSET = 64;
const SKR_DIVISOR = 1_000_000;
const SHARE_PRECISION = 1_000_000_000n;
const COOLDOWN_SECONDS = 48 * 3600;

export const SKR_STAKING_PROGRAM_ID = "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ";
export const SKR_STAKE_CONFIG = "4HQy82s9CHTv1GsYKnANHMiHfhcqesYkK6sB3RDSYyqw";
export const SKR_DEFAULT_GUARDIAN = "DPJ58trLsF9yPrBa2pk6UaRkvqW8hWUYjawe788WBuqr";

const USER_STAKE_SHARES_OFFSET = 105;
const USER_STAKE_COST_BASIS_OFFSET = 121;
const USER_STAKE_UNSTAKING_OFFSET = 153;
const USER_STAKE_UNSTAKE_TIMESTAMP_OFFSET = 161;
const STAKE_CONFIG_SHARE_PRICE_OFFSET = 137;

export interface SkrProfile {
  wallet: string;
  liquid: number;
  staked: number;
  yieldEarned: number;
  unstaking: number;
  total: number;
  guardian: string | null;
  cooldownEndsAt: number | null;
  /** Real Seeker Genesis Token check. "unknown" means the lookup failed; no badge is shown. */
  sgt: SgtStatus;
  updatedAt: number;
  unavailable?: boolean;
}

function readU128LE(data: Buffer, offset: number): bigint {
  const lo = data.readBigUInt64LE(offset);
  const hi = data.readBigUInt64LE(offset + 8);
  return lo + (hi << 64n);
}

function uiAmount(raw: bigint | number): number {
  const n = typeof raw === "bigint" ? Number(raw) : raw;
  return n / SKR_DIVISOR;
}

function deriveUserStakePda(user: PublicKey, guardian: PublicKey, config: PublicKey, program: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("user_stake"), config.toBuffer(), user.toBuffer(), guardian.toBuffer()],
    program,
  );
  return pda;
}

/** The wallet's UserStake account with the (only) Solana Mobile guardian pool. */
export function userStakePosition(walletAddress: string): string {
  return deriveUserStakePda(
    new PublicKey(walletAddress),
    new PublicKey(SKR_DEFAULT_GUARDIAN),
    new PublicKey(SKR_STAKE_CONFIG),
    new PublicKey(SKR_STAKING_PROGRAM_ID),
  ).toBase58();
}

async function readLiquid(connection: Connection, wallet: PublicKey, mint: PublicKey): Promise<number> {
  for (const programId of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
    const ata = getAssociatedTokenAddressSync(mint, wallet, false, programId);
    const info = await connection.getAccountInfo(ata, "confirmed");
    if (!info || info.data.length < TOKEN_ACCOUNT_AMOUNT_OFFSET + 8) continue;
    return uiAmount(Buffer.from(info.data).readBigUInt64LE(TOKEN_ACCOUNT_AMOUNT_OFFSET));
  }
  return 0;
}

async function readStake(
  connection: Connection,
  wallet: PublicKey,
): Promise<{ staked: number; yieldEarned: number; unstaking: number; guardian: string | null; cooldownEndsAt: number | null }> {
  const program = new PublicKey(SKR_STAKING_PROGRAM_ID);
  const config = new PublicKey(SKR_STAKE_CONFIG);
  const guardian = new PublicKey(SKR_DEFAULT_GUARDIAN);
  const pda = deriveUserStakePda(wallet, guardian, config, program);
  const [stakeInfo, configInfo] = await connection.getMultipleAccountsInfo([pda, config], "confirmed");
  if (!stakeInfo || stakeInfo.data.length < USER_STAKE_UNSTAKE_TIMESTAMP_OFFSET + 8 || !configInfo) {
    return { staked: 0, yieldEarned: 0, unstaking: 0, guardian: null, cooldownEndsAt: null };
  }

  const data = Buffer.from(stakeInfo.data);
  const shares = readU128LE(data, USER_STAKE_SHARES_OFFSET);
  const costBasis = readU128LE(data, USER_STAKE_COST_BASIS_OFFSET);
  const unstakingRaw = data.readBigUInt64LE(USER_STAKE_UNSTAKING_OFFSET);
  const unstakeTs = data.readBigInt64LE(USER_STAKE_UNSTAKE_TIMESTAMP_OFFSET);
  const sharePrice = readU128LE(Buffer.from(configInfo.data), STAKE_CONFIG_SHARE_PRICE_OFFSET);

  const deposited = shares === 0n ? 0n : (shares * costBasis) / SHARE_PRECISION;
  const current = shares === 0n ? 0n : (shares * sharePrice) / SHARE_PRECISION;
  const yieldRaw = current > deposited ? current - deposited : 0n;
  const unstaking = uiAmount(unstakingRaw);
  const cooldownEndsAt = unstakingRaw > 0n && unstakeTs > 0n
    ? Number(unstakeTs) + COOLDOWN_SECONDS
    : null;

  return {
    staked: uiAmount(current),
    yieldEarned: uiAmount(yieldRaw),
    unstaking,
    guardian: shares > 0n || unstakingRaw > 0n ? SKR_DEFAULT_GUARDIAN : null,
    cooldownEndsAt,
  };
}

export function loadSkrProfile(walletAddress: string): Promise<SkrProfile> {
  return ttlCached(`profile:${walletAddress}`, TTL.profile, async () => {
    const wallet = new PublicKey(walletAddress);
    const mint = new PublicKey(process.env.NEXT_PUBLIC_SKR_MINT?.trim() || SKR_MINT);
    const [chain, sgt] = await Promise.all([
      withConnection(async (connection) => {
        const [liquid, stake] = await Promise.all([readLiquid(connection, wallet, mint), readStake(connection, wallet)]);
        return { liquid, stake };
      }),
      checkSgt(wallet.toBase58()),
    ]);
    const { liquid, stake } = chain;
    return {
      wallet: wallet.toBase58(),
      liquid,
      staked: stake.staked,
      yieldEarned: stake.yieldEarned,
      unstaking: stake.unstaking,
      total: liquid + stake.staked + stake.unstaking,
      guardian: stake.guardian,
      cooldownEndsAt: stake.cooldownEndsAt,
      sgt,
      updatedAt: Date.now(),
    } satisfies SkrProfile;
  });
}

export function skrStatRows(profile: Pick<SkrProfile, "liquid" | "staked" | "yieldEarned" | "unstaking" | "guardian" | "cooldownEndsAt">): { label: string; value: string }[] {
  const unstaking = formatSkr(profile.unstaking);
  const cooldown = profile.cooldownEndsAt && profile.unstaking > 0 ? " (cooldown)" : "";
  return [
    { label: "Liquid", value: formatSkr(profile.liquid) },
    { label: "Staked", value: formatSkr(profile.staked) },
    { label: "Yield", value: formatSkr(profile.yieldEarned) },
    { label: "Unstaking", value: `${unstaking}${cooldown}` },
    { label: "Guardian", value: profile.guardian ? shortenWallet(profile.guardian) : "None" },
  ];
}

export function formatSkr(amount: number): string {
  if (!Number.isFinite(amount)) return "0";
  if (amount === 0) return "0";
  if (amount >= 1000) return amount.toLocaleString("en-US", { maximumFractionDigits: 1 });
  return amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function shortenWallet(wallet: string): string {
  if (wallet.length < 10) return wallet;
  return `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;
}
