// On-chain sources for the Seeker Ecosystem sections. Every program id here is from
// official Solana Mobile documentation or a Solana Mobile announcement, and was
// re-checked on chain:
// - SKR staking program, Stake Config, Stake Vault and SKR mint:
//   https://docs.solanamobile.com/solana-mobile-stack/skr
//   Account layouts, instruction and event discriminators come from the staking
//   program's Anchor IDL, which is published on chain on that program account.
// - Guardians program: named by Solana Mobile in "Introducing The First Solana Mobile
//   Guardians" (11 Nov 2026). It has no public IDL; the vote layout was decoded by
//   SKR.site from the program's own logs and account data.
export const STAKING_PROGRAM = "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ";
export const SKR_MINT = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
export const STAKE_CONFIG = "4HQy82s9CHTv1GsYKnANHMiHfhcqesYkK6sB3RDSYyqw";
export const STAKE_VAULT = "8isViKbwhuhFhsv2t8vaFL74pKCqaFPQXo1KkeQwZbB8";
export const GUARDIANS_PROGRAM = "GUARDsVUfAaydbPU6QGcpWRLUkExaULtaygwEtkdhZAD";
/** Guardians program config account, listed as an account in the first vote Solana Mobile links. */
export const GUARDIANS_CONFIG = "4ipck9zM9o5cwBwtsuwKD4zQRbFaYBTeWiKt7bW9NSrR";

export const DOCS_SKR = "https://docs.solanamobile.com/solana-mobile-stack/skr";
export const BLOG_GUARDIANS = "https://solanamobile.com/blog/introducing-the-first-solana-mobile-guardians";
export const JITO_GUARDIANS_POST = "https://www.jito.network/blog/december-2025-monthly-roundup/";
export const FIRST_VOTE_SIG = "2hhMPgF8rBTKBTDevFqHPqB7woDgaRoisUhWF8iszFdJfSVLyBvLpDZbfUUeJUbtzE977CrZAn6Mt7tatxxUJpeL";
export const FIRST_VOTE_URL = `https://orbmarkets.io/tx/${FIRST_VOTE_SIG}`;

export const TOKEN_DECIMALS = 6;
export const SHARE_SCALE = 1_000_000_000n;

/** UserStake accounts are 169 bytes (8-byte discriminator + the UserStake fields in the on-chain IDL).
 *  We read bytes 41..169: user, guardian pool, shares, cost basis, guardian commission reference,
 *  unstaking amount, unstake timestamp. */
export const USER_STAKE_SIZE = 169;
export const USER_STAKE_SLICE = { offset: 41, length: 128 } as const;

/** Anchor event-CPI tag, then the event discriminators from the staking IDL. */
export const EVENT_IX_TAG = "e445a52e51cb9a1d";
export const STAKING_EVENTS: Record<string, "stake" | "unstake" | "withdraw" | "cancel"> = {
  "0b922dcde63ad5f0": "stake", // Staked
  "1bb39cd72f47c307": "unstake", // Unstaked
  "1459dfc6c27cdb0d": "withdraw", // Withdrawn
  "66dfbd65c9dfb426": "cancel", // UnstakeCancelled
};

/** Guardians program instruction discriminators (from its program logs: "Instruction: vote" etc.). */
export const GUARDIAN_IX = {
  vote: "e36e9b17887eac19",
  propose: "9c2bba18742c1147",
} as const;
export const GUARDIAN_APP_DISCRIMINATOR = "bdc0f3978d4ee311";
/** Offset of the app's registered name (u32 length + UTF-8) inside a Guardians app account. */
export const GUARDIAN_APP_NAME_OFFSET = 125;

export type GuardianConfidence = "official" | "guess" | "unknown";
export type GuardianSource = { label: string; url: string };

export interface GuardianIdentity {
  name: string | null;
  confidence: GuardianConfidence;
  how: string;
  sources: GuardianSource[];
}

const srcConfig: GuardianSource = {
  label: "Guardians program config account",
  url: `https://solscan.io/account/${GUARDIANS_CONFIG}`,
};
const srcBlog: GuardianSource = {
  label: "Solana Mobile, Introducing The First Solana Mobile Guardians, 11 Nov 2026",
  url: BLOG_GUARDIANS,
};
const srcFirstVote: GuardianSource = {
  label: "First on-chain vote (linked from that Solana Mobile post)",
  url: FIRST_VOTE_URL,
};

/** Who each voting key is, and how we know. Names are only "official" when a primary
 *  source publishes the key itself (or links a transaction that key signed). */
export const GUARDIAN_KEYS: Record<string, GuardianIdentity> = {
  VoTERefKuk8icVkXWwiHhXvW7C9QCUTB23BQR6CNpNm: {
    name: "Solana Mobile",
    confidence: "official",
    how: "This key signed the first Guardian vote, which Solana Mobile links from its 11 Nov 2026 Guardians announcement. The same key is listed in the Guardians program config account from that transaction.",
    sources: [srcBlog, srcFirstVote, srcConfig],
  },
  J1toG1dmGFGcfC1Ut7p9hYZb23j7J3etjXUiMHkSkyqs: {
    name: "Jito",
    confidence: "guess",
    how: "Best guess. This voting key is listed in the Guardians program config, and the address starts with J1to. Solana Mobile names Jito as one of the three live Guardians, and Jito has said it joined, but we have not found a Jito or Solana Mobile page that publishes this key.",
    sources: [srcBlog, { label: "Jito Foundation, December monthly roundup (joined as a Guardian)", url: JITO_GUARDIANS_POST }, srcConfig],
  },
  FVpommrn35fk8xRhAVkx2KdJtmWNEwNyJxm53xnLRoNx: {
    name: "Helius",
    confidence: "guess",
    how: "Best guess. This voting key is listed in the Guardians program config. Solana Mobile names Helius as one of the three live Guardians. We have not found a Helius or Solana Mobile page that publishes this key, so the name is inferred as the remaining official Guardian.",
    sources: [srcBlog, srcConfig],
  },
};

/** Our own leaderboard rule, documented on the page: a wallet with 50,000,000 SKR or more
 *  of active stake is set aside so the list shows individual holders. On 6 Dec 2026 that was
 *  51 wallets holding about 79% of staked SKR, with a clear gap below them (the next wallet
 *  held about 21.5M). This cutoff is SKR.site's, not a published Solana Mobile rule. */
export const TREASURY_MIN_SKR = 50_000_000;

/** Activity lists moves of at least this size. Smaller moves (thousands of 1 SKR stakes an hour) are left out. */
export const FLOW_MIN_SKR = 10_000;
