// On-chain sources for the Seeker Ecosystem sections. Every id here was checked on chain:
// - SKR staking program: its Anchor IDL is published on chain (account layouts, instruction and event
//   discriminators below come from that IDL). Same ids as SKR Eyes (MIT, github.com/busminer/skr-ecosystem-eyes).
// - Guardians program: named by Solana Mobile ("Introducing The First Solana Mobile Guardians", Nov 11, 2026).
//   It has no public IDL; the vote layout below was decoded by us and cross-checked vote by vote against
//   the public SKR Eyes index (66 of 66 votes agreed on Dec 6, 2026).
export const STAKING_PROGRAM = "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ";
export const SKR_MINT = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
export const STAKE_CONFIG = "4HQy82s9CHTv1GsYKnANHMiHfhcqesYkK6sB3RDSYyqw";
export const STAKE_VAULT = "8isViKbwhuhFhsv2t8vaFL74pKCqaFPQXo1KkeQwZbB8";
export const GUARDIANS_PROGRAM = "GUARDsVUfAaydbPU6QGcpWRLUkExaULtaygwEtkdhZAD";

export const TOKEN_DECIMALS = 6;
export const SHARE_SCALE = 1_000_000_000n;

/** UserStake accounts are 169 bytes. We read bytes 41..169: user, guardian pool, shares, cost basis,
 *  guardian commission reference, unstaking amount, unstake timestamp (offsets per the on-chain IDL). */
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

/** Who each voting key is, and how we know. */
export const GUARDIAN_KEYS: Record<string, { name: string; how: string }> = {
  VoTERefKuk8icVkXWwiHhXvW7C9QCUTB23BQR6CNpNm: {
    name: "Solana Mobile",
    how: "Signed the first vote ever, which Solana Mobile links in its Nov 11, 2026 Guardians post.",
  },
  J1toG1dmGFGcfC1Ut7p9hYZb23j7J3etjXUiMHkSkyqs: {
    name: "Jito",
    how: "Labelled Jito by SKR Eyes. Not confirmed by Jito itself.",
  },
  FVpommrn35fk8xRhAVkx2KdJtmWNEwNyJxm53xnLRoNx: {
    name: "Helius",
    how: "Labelled Helius by SKR Eyes. Not confirmed by Helius itself.",
  },
};

/** Treasury-size rule (documented on the page): a wallet with 50,000,000 SKR or more of active stake is set
 *  aside from the people's leaderboard. On Dec 6, 2026 that was 51 wallets holding about 79% of the vault, with
 *  a clear gap below them (the next wallet held about 21.5M). Same idea as SKR Eyes' "treasury-size wallets". */
export const TREASURY_MIN_SKR = 50_000_000;

/** Flow tracks moves of at least this size. Smaller moves (thousands of 1 SKR stakes an hour) are left out. */
export const FLOW_MIN_SKR = 10_000;
