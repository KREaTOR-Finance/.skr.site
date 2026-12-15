import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = { title: { absolute: "Terms of Use · SKR.site" }, description: "Terms for using SKR.site and the SKR.site Android app." };

export default function Page() {
  return (
    <InfoPage>
      <h1>Terms of Use</h1>
      <p className="updated">Last updated: December 7, 2026</p>
      <p className="tldr"><b>In short:</b> free, read-only, information only (not advice), no warranty, and independent: not affiliated with Solana Foundation or Solana Mobile.</p>
      <p>These terms cover skr.site and the SKR.site Android app, run by Thomas Cash / KREaTOR (&quot;we&quot;). By using them you agree to these terms.</p>

      <h2>What SKR.site is</h2>
      <p>SKR.site is a free, read-only tool. It explains public Solana transactions in plain words, counts Solana Mobile&apos;s SKR buy and burn and makes a Passport card from public on-chain facts. Browsing is read-only. Editing your own Passport asks your wallet to sign only the Passport record updates you approve; SKR.site never signs for you, never holds custody and never sends funds or tokens to anyone (a new record holds a small SOL rent deposit in its own account, shown before you approve).</p>

      <h2>Information only</h2>
      <p>Everything shown is for information. It is not financial, investment, tax or legal advice. Explanations are generated automatically from blockchain data and our list of verified programs and tokens. Anything we can&apos;t confirm from a verified source is labeled <b>Best guess</b>. Always check the original transaction (every explanation links to Solscan) before relying on it.</p>

      <h2>No warranty</h2>
      <p>SKR.site is provided &quot;as is&quot; without warranties of any kind. Data comes from third parties (Helius, Solana RPC nodes, AllDomains, token lists) and can be late, incomplete or wrong. To the extent the law allows, we are not liable for losses from using or relying on SKR.site.</p>

      <h2>Fair use</h2>
      <p>Don&apos;t abuse the service: no scraping at high volume, no attempts to break or overload it, and nothing illegal. We may rate-limit or block traffic that harms the service.</p>

      <h2>Not affiliated</h2>
      <p>SKR.site is an independent project. It is not made, endorsed or run by Solana Mobile, the Solana Foundation, Helius, AllDomains or Solscan. Names and marks belong to their owners.</p>

      <h2>Pages on name.skr.site</h2>
      <p>A <code>name.skr.site</code> address shows that name&apos;s read-only Seeker Passport, built only from public on-chain facts. SKR.site does not host websites or other content that .skr holders upload.</p>

      <h2>Changes</h2>
      <p>We may update these terms. The date at the top shows the latest version.</p>

      <h2>Contact</h2>
      <p>See the <a href="/support">Support page</a>.</p>
    </InfoPage>
  );
}
