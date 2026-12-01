# SeekerScan (round one)

A read-only Android app for Solana Mobile / Seeker that explains any wallet or transaction in plain words.
It never connects a wallet and never signs anything. Its only Android permission is INTERNET.

Paste a **wallet**, a **transaction signature** or a **.skr name**. The single search bar figures out which one it is.

- **Wallet:** a header with the .skr name and SOL / SKR balances, then cards newest first, grouped by day.
- **Signature:** a single card.
- **Card:** one plain sentence, then a row with the time, the fee and a status dot. Below that, a collapsed
  "What happened" step list and a "View on Solscan" link. Amounts use JetBrains Mono.
- **Best guess:** a small chrome tag, plus a dotted underline on the uncertain part. Tap either one to see why.

## Where explanations come from (verified sources only)

| Source | Used for |
|---|---|
| Helius Enhanced Transactions (with a key) | wallet history and Helius's own type/source labels |
| The chain itself, through public RPC `jsonParsed` | balance changes, inner instructions, program logs |
| `src/programs.js` | known programs. Each entry cites its official docs, IDL or repo |
| On-chain Anchor IDL of the SKR staking program | stake, unstake, withdraw and cancel; amounts come from emitted events |
| Metaplex Bubblegum IDL | compressed NFT mint, transfer and burn |
| Jupiter verified token list (snapshot in `src/data/verified-tokens.json`) | token symbols |
| AllDomains (`@onsol/tldparser`) | `.skr` lookups in both directions |

Anything that relies on something else, such as a metadata-only token symbol or an unverified program, is labeled **Best guess**.

## Network and key

- **No key:** the app uses the free public Solana RPC, which is slower. It can miss incoming token
  transfers that only touch your token accounts.
- **Helius key:** paste a free key from helius.dev in **Settings**. It is stored in the app's private
  storage and excluded from backups. The native layer adds it to Helius requests, so the web UI never sees it.
- **Allowlist:** the native bridge only talks HTTPS to `mainnet.helius-rpc.com` and `api.mainnet-beta.solana.com`.
- **The key is never baked into the APK at build time.** The APK is published publicly, and anything inside it can be extracted.

## Test set

`test/testset.json` holds 83 real mainnet transactions (raw RPC fixtures in `test/fixtures/rpc`). Each has
a hand-reviewed expected sentence.

```
npm test                 # unit tests (detector + parser, incl. Helius-shape fixtures)
npm run testset          # per-type correct / Best guess table
HELIUS_API_KEY=... npm run helius-check   # same set through Helius's parser (key read from env only)
```

| type | cards | correct | Best guess |
|---|---|---|---|
| transfer | 17 | 17 | 3 |
| swap | 15 | 15 | 0 |
| stake | 10 | 10 | 0 |
| unstake | 13 | 12 | 0 |
| nft | 15 | 15 | 0 |
| failed / unknown | 13 | 13 | 0 |
| **total** | **83** | **82** | **3 (3.6%)** |

The quality bar is at most about 1 in 5 Best guess cards. The one miss is a Sanctum LST unstake, where
the net-only wording understates the amount.

Caveat: the expected sentences were drafted from the parser's output and then reviewed by hand. That
makes this a regression set, not an independent audit.

## Build

```
npm install
npm run build:web        # esbuild → web-dist/ and android/app/src/main/assets/www
npm run preview          # desktop preview (public RPC may refuse browser origins; the app uses the native bridge)
SEEKERSCAN_STORE_FILE=... SEEKERSCAN_STORE_PASSWORD=... scripts/build-apk.sh
```

Android: a minimal Kotlin WebView app (`android/`), using AGP 8.9.1, Kotlin 2.2.20 and Gradle 8.11.1.
minSdk is 26 and targetSdk is 35. The signing keystore lives outside the repo.
