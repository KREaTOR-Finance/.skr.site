# SKR.site (Web + Android shell)

skr.site is a read-only Solana Seeker companion: **SeekerScan** (every transaction in plain words) and the **Seeker Passport** (a 3D card made from on-chain facts),
plus a small page counting Solana Mobile's official SKR buy-and-burn.
It never connects a wallet and never signs. The Android app in `seekerscan/android` is a thin WebView shell
around https://www.skr.site and contains no keys.

## Data and the Helius key

- The browser and the app only call skr.site's own API routes: `/api/scan/wallet`, `/api/scan/tx`,
  `/api/scan/resolve`, `/api/scan/names`, `/api/scan/symbols`, `/api/metrics/burn` (plus the existing `/api/skr-profile`).
- Those routes call Helius **on the server**, with the key in the server-only env var `HELIUS_API_KEY`
  (set it in Vercel → Project → Settings → Environment Variables). If it isn't set, the server falls back to a
  Helius URL in `SOLANA_RPC_URLS`, then to the public Solana RPC. `/api/scan/health` says which source is live
  without revealing the key.
- Never put a Helius key in a `NEXT_PUBLIC_*` variable: those are copied into the browser bundle.
- The parser and wording live in `seekerscan/src` and are shared with the round-one tests (`npm run test:seekerscan`).


## Run

```bash
npm install
npm run dev
npm run build
npm run lint
npm run test
```

## Environment

Set public chain values for the target network:

```bash
NEXT_PUBLIC_SKR_PROGRAM_ID=<deployed_program_pubkey>
NEXT_PUBLIC_SOLANA_CHAIN=mainnet
NEXT_PUBLIC_SOLANA_RPC_URLS=https://api.mainnet-beta.solana.com,https://mainnet.helius-rpc.com/?api-key=<YOUR_HELIUS_API_KEY>
NEXT_PUBLIC_SKR_MINT=<skr_mint_pubkey>
NEXT_PUBLIC_SKR_TREASURY=<treasury_wallet_pubkey>
```

For devnet testing, use devnet program, test mint, and treasury public keys only. Do not put wallet secrets in `.env`, Vercel, Android resources, or git.

Storage uploader configuration:

```bash
# optional: arweave or ipfs (defaults to arweave when ARWEAVE_JWK is present, else ipfs)
STORAGE_PROVIDER=ipfs

# for Pinata IPFS uploads
PINATA_JWT=<pinata_jwt>

# for Arweave uploads (JWK JSON)
ARWEAVE_JWK=<arweave_jwk_json>
```

## Current on-chain flow

- Build a template-specific draft.
- Premium templates check the matching template entitlement.
- If needed, build and submit `purchase_template` for that template.
- Upload sanitized page HTML through the gateway.
- Build and submit `record_publish` with domain, template, content URI, and page proof.
- Refresh chain state and render the receipt.

## Public surfaces

- `https://skr.site` opens SeekerScan; `/passport`, `/privacy`, `/terms` and `/support` are also served there.
- `https://<name>.skr.site` shows that name's read-only Seeker Passport (wildcard routing is unchanged; the page is `/resolve/<name>`). SKR.site does not host holder-made websites.
- `https://skr.site/reverse` provides a wallet-to-.skr lookup page.
- `https://skr.site/api/reverse?wallet=<wallet>` returns the reverse lookup as JSON.

For production DNS, point `*.skr.site` to the deployed Next.js host and keep `skr.site` on the same deployment.

Before the wildcard domain is ready, use Vercel's generated domain for testing:

- Home (SeekerScan): `https://<project>.vercel.app`
- Forward resolver: `https://<project>.vercel.app/resolve/<name>`
- Find by wallet: `https://<project>.vercel.app/reverse`
- Reverse API: `https://<project>.vercel.app/api/reverse?wallet=<wallet>`

## Compliance note

- See `docs/compliance.md` for the v1 storage/resolver trust model and upload compliance decision.
