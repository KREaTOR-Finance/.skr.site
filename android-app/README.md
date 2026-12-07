# SKR.site — native Android app (Seeker / Solana dApp Store)

Independent community app. Not affiliated with or endorsed by Solana Mobile, Solana Foundation or AllDomains.

Built from the official Solana Mobile template (`solana-mobile create --template expo-web3js-minimal`,
Apache-2.0, see `LICENSE-solana-mobile-template`).

- Package `site.skr.seekerscan`, version 2.0.0 (versionCode 200), updates the 1.0.0 dApp Store build.
- Tabs: Ecosystem, SeekerScan, Passport. Safety / Privacy / Terms screens, first-run tutorial.
- All data comes from the public `https://www.skr.site/api/*` routes. No RPC key is in the app.
- Wallet: Mobile Wallet Adapter only (`@solana-mobile/mobile-wallet-adapter-protocol-web3js`), e.g. Seed Vault.
  The app never sees keys.
- Passport edit can sign exactly one kind of transaction: an AllDomains record Create/Update on the connected
  owner's own `.skr` name, plus compute budget. `lib/passportEdit/guard.ts` enforces this on the server and again
  on the device before the wallet is asked. It is kept byte-identical to `app/lib/passportEdit/` (see
  `tests/android-app-parity.test.ts`).
- Permissions: `INTERNET` only.

## Build

```sh
npm ci
npm run typecheck && npm run lint
npx expo prebuild --platform android --clean
# release signing comes from env vars SKR_RELEASE_STORE_FILE / _STORE_PASSWORD / _KEY_ALIAS / _KEY_PASSWORD
cd android && ./gradlew assembleRelease
```

The keystore is never committed.
