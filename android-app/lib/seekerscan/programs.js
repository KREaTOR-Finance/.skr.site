// Verified program registry. Every entry names the public source we checked it against.
// Roles: infra (plumbing that never changes the story), swap, stake, nft, name.
// A program that is NOT in this list is treated as unverified, and anything we say
// that depends on it gets the "Best guess" tag.

const EXPLORER = "Solana Explorer program registry (github.com/solana-foundation/explorer app/utils/programs.ts)";

export const PROGRAMS = {
  // --- infra ---
  "11111111111111111111111111111111": { name: "System Program", role: "infra", source: EXPLORER },
  ComputeBudget111111111111111111111111111111: { name: "Compute Budget", role: "infra", source: EXPLORER },
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: { name: "Token Program", role: "infra", source: EXPLORER },
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: { name: "Token-2022", role: "infra", source: EXPLORER },
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: { name: "Associated Token Account", role: "infra", source: EXPLORER },
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: { name: "Memo", role: "infra", source: EXPLORER },
  Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo: { name: "Memo v1", role: "infra", source: EXPLORER },
  AddressLookupTab1e1111111111111111111111111: { name: "Address Lookup Table", role: "infra", source: EXPLORER },
  Ed25519SigVerify111111111111111111111111111: { name: "Ed25519 signature check", role: "infra", source: EXPLORER },
  KeccakSecp256k11111111111111111111111111111: { name: "Secp256k1 signature check", role: "infra", source: EXPLORER },
  L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95: { name: "Lighthouse (wallet safety check)", role: "infra", source: EXPLORER },
  noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV: { name: "SPL Noop", role: "infra", source: "Solana Program Library account-compression docs" },
  mnoopTCrg4p8ry25e4bcWA9XZjbNjMTfgYVGGEdRsf3: { name: "Metaplex Noop", role: "infra", source: "Metaplex Bubblegum v2 docs (developers.metaplex.com)" },
  cmtDvXumGCrqC1Age74AVPhSRVXJMd8PJS91L8KbNCK: { name: "Account Compression", role: "infra", source: EXPLORER },
  mcmt6YrQEMKw8Mw43FmpRLmf7BqRnFMKmAcbxE3xkAW: { name: "Metaplex Account Compression", role: "infra", source: "Metaplex Bubblegum v2 docs (developers.metaplex.com)" },

  // --- staking ---
  Stake11111111111111111111111111111111111111: { name: "Solana Stake Program", short: "native staking", role: "stake", source: EXPLORER },
  SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ: { name: "SKR Staking", short: "SKR staking", role: "skr-stake", source: "Solana Mobile docs (docs.solanamobile.com/solana-mobile-stack/skr) + on-chain Anchor IDL" },
  SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy: { name: "SPL Stake Pool", short: "a stake pool", role: "stake-pool", source: EXPLORER },
  SP12tWFxD9oJsVWNavTTBZvMbA6gkAmxtVgxdqvyvhY: { name: "Sanctum Stake Pool", short: "Sanctum", role: "stake-pool", source: "Sanctum docs, Deployed programs (learn.sanctum.so)" },
  SPMBzsVUuoHA4Jm6KunbsotaahvVikZs1JyTW6iJvbn: { name: "Sanctum Multi Stake Pool", short: "Sanctum", role: "stake-pool", source: "Sanctum docs, Deployed programs (learn.sanctum.so)" },
  MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD: { name: "Marinade", short: "Marinade", role: "stake-pool", source: EXPLORER },

  // --- swaps (aggregators first: they name the trade) ---
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: { name: "Jupiter", role: "swap", aggregator: true, source: "Jupiter developer docs (dev.jup.ag)" },
  DF1ow4tspfHX9JwWJsAb9epbkA8hmpSEAtxXy1V27QBH: { name: "DFlow", role: "swap", aggregator: true, source: "Helius parsed-data catalog (helius.dev/parsed-data/dflow/program-v4)" },
  proVF4pMXVaYqmy4NjniPh4pqKNfMmsihgd4wdkCX3u: { name: "OKX DEX", role: "swap", aggregator: true, source: "OKX DEX smart-contract docs (web3.okx.com)" },
  "61DFfeTKM7trxYcPQCM78bJ794ddZprZpAwAnLiwTpYH": { name: "Jupiter", role: "swap", source: "Jupiter developer docs, Order Engine (developers.jup.ag/docs/swap/routing/rfq/v1/settlement)" },
  T1TANpTeScyeqVzzgNViGDNrkQ6qHz9KrSBS4aNXvGT: { name: "Titan", role: "swap", aggregator: true, source: "Titan developer docs (titan-exchange.gitbook.io)" },
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": { name: "Raydium", role: "swap", source: EXPLORER },
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: { name: "Raydium", role: "swap", source: "Raydium docs, program addresses (docs.raydium.io)" },
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: { name: "Raydium", role: "swap", source: "Raydium docs, program addresses (docs.raydium.io)" },
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: { name: "Orca", role: "swap", source: "Orca Whirlpools docs (dev.orca.so)" },
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: { name: "Meteora", role: "swap", source: "Meteora DLMM docs (docs.meteora.ag)" },
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: { name: "Meteora", role: "swap", source: "Meteora DAMM v2 docs (docs.meteora.ag)" },
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: { name: "PumpSwap", role: "swap", source: "Pump.fun public program docs (github.com/pump-fun/pump-public-docs)" },
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": { name: "Pump.fun", role: "swap", source: "Pump.fun public program docs (github.com/pump-fun/pump-public-docs)" },
  PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY: { name: "Phoenix", role: "swap", source: "Phoenix docs (github.com/Ellipsis-Labs/phoenix-v1)" },

  // --- NFTs ---
  M2mx93ekt1fmXSVkTrUL9xVFHkmME8HTUi5Cyc5aF7K: { name: "Magic Eden", role: "nft-market", source: "Magic Eden developer docs + Helius docs examples" },
  TCMPhJdwDryooaGtiocG1u3xcYbRpiJzb283XfCZsDp: { name: "Tensor", role: "nft-market", source: "Tensor developer docs (docs.tensor.trade)" },
  TSWAPaqyCSx2KABk68Shruf4rp7CxcNi8hAsbdwmHbN: { name: "Tensor", role: "nft-market", source: "Tensor developer docs (docs.tensor.trade)" },
  BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY: { name: "Metaplex Bubblegum", short: "compressed NFT", role: "nft", source: "Metaplex docs (developers.metaplex.com)" },
  metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s: { name: "Metaplex Token Metadata", role: "nft", source: EXPLORER },
  CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d: { name: "Metaplex Core", role: "nft", source: "Metaplex Core docs (developers.metaplex.com)" },

  // --- names ---
  ALTNSZ46uaAUU7XUV6awvdorLGqAsPwa9shm7h4uP2FK: { name: "AllDomains", role: "name", source: "AllDomains docs (docs.alldomains.id)" },
};

export const SKR_STAKING = {
  program: "SKRskrmtL83pcL4YqLWt6iPefDqwXQWHSw9S9vz94BZ",
  vault: "8isViKbwhuhFhsv2t8vaFL74pKCqaFPQXo1KkeQwZbB8",
  config: "4HQy82s9CHTv1GsYKnANHMiHfhcqesYkK6sB3RDSYyqw",
  guardianPool: "DPJ58trLsF9yPrBa2pk6UaRkvqW8hWUYjawe788WBuqr",
  // Anchor discriminators from the program's own on-chain IDL (account 4aAEUKCcju9iAEAgdeaNz4RC7sCPv63q5g714nw4QY68)
  ix: {
    ceb0ca12c8d1b36c: "stake",
    "5a5f6b2acd7c32e1": "unstake",
    b712469c946da122: "withdraw",
    "404135e37d9903a7": "cancel_unstake",
  },
  // Anchor emit_cpi! event tag + event discriminators (sha256("event:<Name>")[0..8])
  eventIxTag: "e445a52e51cb9a1d",
};

// Native stake program instruction indexes (u32 little endian, first 4 bytes of data).
export const STAKE_IX = ["initialize", "authorize", "delegate", "split", "withdraw", "deactivate", "setLockup", "merge", "authorizeWithSeed", "initializeChecked", "authorizeChecked", "authorizeCheckedWithSeed", "setLockupChecked", "getMinimumDelegation", "deactivateDelinquent", "redelegate", "moveStake", "moveLamports"];

export function programInfo(id) {
  return PROGRAMS[id] || null;
}

export function isInfra(id) {
  return PROGRAMS[id]?.role === "infra";
}

// Helius "source" values we treat as naming a venue (Helius is a verified source in our rules).
export const HELIUS_SOURCE_NAMES = {
  JUPITER: "Jupiter", RAYDIUM: "Raydium", ORCA: "Orca", METEORA: "Meteora", PUMP_FUN: "Pump.fun", PUMP_AMM: "PumpSwap",
  MAGIC_EDEN: "Magic Eden", TENSOR: "Tensor", PHOENIX: "Phoenix", OKX_DEX_ROUTER: "OKX DEX", DFLOW: "DFlow",
  SYSTEM_PROGRAM: null, SOLANA_PROGRAM_LIBRARY: null, STAKE_PROGRAM: null, UNKNOWN: null,
  METAPLEX: "Metaplex", BUBBLEGUM: "Metaplex Bubblegum", CANDY_MACHINE_V3: "Candy Machine", CANDY_MACHINE_V2: "Candy Machine",
  MARINADE: "Marinade", SANCTUM: "Sanctum", STAKE_POOL: "a stake pool", LIFINITY: "Lifinity", ALDRIN: "Aldrin", OPENBOOK: "OpenBook",
  HADESWAP: "Hadeswap", SOLANART: "Solanart", EXCHANGE_ART: "Exchange Art", FORM_FUNCTION: "Formfunction", CORAL_CUBE: "Coral Cube",
};

// Metaplex Bubblegum (compressed NFTs). Discriminators + account positions from the official IDL
// (github.com/metaplex-foundation/mpl-bubblegum idls/bubblegum.json).
export const BUBBLEGUM = {
  program: "BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY",
  ix: {
    a334c8e78c0345ba: { name: "transfer", owner: 1, newOwner: 3 },
    "772806ebeaddf831": { name: "transferV2", owner: 3, newOwner: 5 },
    "9162c076b8937668": { name: "mintV1", newOwner: 1 },
    "9912b22fc59e560f": { name: "mintToCollectionV1", newOwner: 1 },
    "78791792ad6ec7cd": { name: "mintV2", newOwner: 4 },
    "746e1d386bdb2a5d": { name: "burn", owner: 1 },
    "73d222f0e88fb710": { name: "burnV2", owner: 3 },
  },
  // Other Bubblegum instructions (names from the official IDL; discriminator = first 8 bytes of sha256("global:<snake_name>")).
  other: {"aab62bef614ee1ba": {"name": "update_metadata", "group": "update"}, "2b67592a79f23e48": {"name": "update_metadata_v2", "group": "update"}, "3b386f2b5f0e0b3d": {"name": "update_asset_data_v2", "group": "update"}, "34116084470455c2": {"name": "verify_creator", "group": "verify"}, "558a8c2a16f17666": {"name": "verify_creator_v2", "group": "verify"}, "6bb2392769737098": {"name": "unverify_creator", "group": "verify"}, "ae701d8ee664ef07": {"name": "unverify_creator_v2", "group": "verify"}, "387165fd4f377aa9": {"name": "verify_collection", "group": "verify"}, "fafb2a6a2989baa8": {"name": "unverify_collection", "group": "verify"}, "ebf279d89eeab4ea": {"name": "set_and_verify_collection", "group": "verify"}, "e5233d5b0f0e63a0": {"name": "set_collection_v2", "group": "verify"}, "5a934bb255580489": {"name": "delegate", "group": "control"}, "5f577d8cb58380e3": {"name": "delegate_v2", "group": "control"}, "c897f46610c3ff03": {"name": "freeze_v2", "group": "control"}, "6085655d52dc92bf": {"name": "thaw_v2", "group": "control"}, "11e523dabef1fa7b": {"name": "delegate_and_freeze_v2", "group": "control"}, "56d6be25a7041c74": {"name": "thaw_and_revoke_v2", "group": "control"}, "b58dce3af2c798a8": {"name": "set_non_transferable_v2", "group": "control"}},
};
