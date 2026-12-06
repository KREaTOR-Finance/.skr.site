# SeekerScan (round one)

A read-only Android app for Solana Mobile / Seeker that explains any wallet or transaction in plain words.
It never connects a wallet and never signs anything. Its only Android permission is INTERNET.

Paste a **wallet**, a **transaction signature** or a **.skr name**. The single search bar figures out which one it is.

- **Wallet:** a header with the .skr name and SOL / SKR balances, then cards newest first, grouped by day.
- **Signature:** a single card.
- **Card:** one plain sentence, then a row with the time, the fee and a status dot. Below that, a collapsed
  "What happened" step list and a "View on Solscan" link. Amounts, addresses and fees use JetBrains Mono.
- **Best guess:** a small chrome tag, plus a dotted underline on the uncertain part. Tap either one to see why.

## Where explanations come from (verified sources only)

| Source | Used for |
|---|---|
| Helius Enhanced Transactions (with a key) | finds the wallet's history (including incoming token transfers), plus Helius's own type/source labels as hints. Amounts, signers and program logs come from the raw on-chain transaction fetched through Helius RPC |
| The chain itself, through public RPC `jsonParsed` | balance changes, inner instructions, program logs |
| `src/programs.js` | known programs. Each entry cites its official docs, IDL or repo |
| On-chain Anchor IDL of the SKR staking program | stake, unstake, withdraw and cancel; amounts come from emitted events |
| Metaplex Bubblegum IDL | compressed NFT mint, transfer and burn |
| Jupiter verified token list (snapshot in `src/data/verified-tokens.json`) | token symbols |
| AllDomains (`@onsol/tldparser`) | `.skr` lookups in both directions |

| `src/burn.js` | the official SKR buy-and-burn wallet `AFuZE1beQGWVBHMHUPJf2BSmhj7W5fotjGWeKpi8W3Sf`, named in [Solana Mobile's announcement](https://solanamobile.com/blog/skr-buy-and-burns-are-live). Burns are counted from the chain (`scripts/collect-burns.js`) |

Anything that relies on something else, such as a metadata-only token symbol or an unverified program, is labeled **Best guess**.

## Network and key

- **No key:** the app uses the free public Solana RPC, which is slower. It can miss incoming token
  transfers that only touch your token accounts.
- **Helius key:** paste a free key from helius.dev in **Settings**. It is stored in the app's private
  storage and excluded from backups. The native layer adds it to Helius requests, so the web UI never sees it.
- **Allowlist:** the native bridge only talks HTTPS to `mainnet.helius-rpc.com` and `api.mainnet-beta.solana.com`.
- **The key is never baked into the APK at build time.** The APK is published publicly, and anything inside it can be extracted.

## Test results (real mainnet transactions)

**1. Reviewed regression set**: `test/testset.json`, 83 real transactions plus 11 hand-picked odd cases. Each has a
hand-reviewed expected sentence. It is run in two modes: raw chain data only (public RPC), and with Helius's real labels laid on top
(`test/fixtures/helius-real`, saved from live Helius responses).

```
npm test                    # unit tests, including this set
npm run testset             # per-type table, public RPC mode
npm run testset -- --helius # same set with real Helius labels
```

| type | cards | correct | Best guess |
|---|---|---|---|
| transfer | 17 | 17 | 3 |
| swap | 15 | 15 | 0 |
| stake | 10 | 10 | 0 |
| unstake | 13 | 13 | 1 |
| nft | 15 | 15 | 0 |
| failed / unknown | 13 | 13 | 0 |
| **total** | **83** | **83** | **4 (4.8%)** |

Both modes give the same numbers. The 11 odd cases (burns, sponsored swaps, lookup-table closes, bot programs and others) are all correct
and are kept out of the rate because they were picked on purpose.

Caveat: the expected sentences were first drafted from the parser's output and then reviewed by hand, so this is a
regression set, not an independent audit.

**2. Fresh live run** (Dec 1, 2026): 285 transactions nobody had looked at, pulled through Helius for 24 real wallets
plus 30 recent failed Jupiter / Magic Eden / Tensor transactions, and 300 recent SKR staking-program transactions.
`HELIUS_API_KEY=... npm run live-check -- <wallet> program:<address>` reruns this (key read from env only).

| kind | cards | Best guess |
|---|---|---|
| transfer | 104 | 28 |
| swap | 38 | 0 |
| stake | 42 | 0 |
| unstake | 10 | 1 |
| nft | 46 | 0 |
| failed | 30 | 0 |
| unknown / other | 15 | 0 |
| **total** | **285** | **29 (10.2%)** |
| SKR staking program | 300 (298 stake, 2 unstake) | 0 |

No crashes. Most transfer Best guesses come from bot wallets sending dust through programs nobody has published.
The Helius type labels were used as a cross-check and were wrong in several places (a plain SOL send called an "NFT bid", a Jupiter
swap called "CLOSE_ACCOUNT"), which is why the parser reads the chain itself and only treats Helius labels as hints.

## Build

```
npm install
npm run build:web        # esbuild → web-dist/ and android/app/src/main/assets/www
npm run preview          # desktop preview (public RPC may refuse browser origins; the app uses the native bridge)
SEEKERSCAN_STORE_FILE=... SEEKERSCAN_STORE_PASSWORD=... scripts/build-apk.sh
```

Android: a minimal Kotlin WebView app (`android/`), using AGP 8.9.1, Kotlin 2.2.20 and Gradle 8.11.1.
minSdk is 26 and targetSdk is 35. The signing keystore lives outside the repo.

## SKR metrics: Buy & Burn (0.3.0)

The metrics screen (flame icon in the header, or the "SKR metrics" chip on the home page) shows the official
[SKR Buy and Burn Program](https://solanamobile.com/blog/skr-buy-and-burns-are-live): total burned, share of the
10 billion initial supply, the last burn, the live token supply and a list of recent burns, each with a plain sentence and
a "View on Solscan" link.

- It is a wallet, not a custom program. It buys SKR on the open market (Jupiter swaps and RFQ fills), then signs an SPL Token
  `burnChecked` from its own SKR account with the memo "Solana Mobile burn".
- Burn history through the snapshot date is bundled (`src/data/skr-burns.json`, rebuilt by `HELIUS_API_KEY=... node scripts/collect-burns.js`);
  newer burns are read live through the app's network layer and added to it. If the network is down the app says so and shows the saved count.
- A burn only counts when the **signer/authority is the official wallet and the mint is SKR**, so look-alike burns by other wallets are never labeled as the program.
- **Best guess:** the USDC spent on buys is measured from the account that pays for each fill (`ATXjoLy5...5631`). Solana Mobile has not published it. The
  figures fit the official first monthly order ($24,573 = 28 daily buys of $877.61).
- The parser explains both sides: the daily burn and the swap that fed it.

## Type system (0.4.0)

One typeface pair on every screen, bundled in the app (SIL OFL 1.1, no network font loads; the CSP stays `font-src 'self'`):

- **Inter** (variable) for headings, body and UI. Headings are 700/800 with slightly tight tracking, never italic.
- **JetBrains Mono** (variable) for every number, amount, address, signature and fee.
- The metrics numbers (Total burned, Last burn, Burns so far, SKR supply, Spent on buys) and the wallet balances use a flip-digit counter
  (`web/flipnum.js`, transform/opacity only). It animates when a value first loads or changes, honors `prefers-reduced-motion`
  (plain digits) and leaves a single readable text node for screen readers. Transaction cards and body text never animate.
