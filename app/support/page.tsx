import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = { title: { absolute: "Support · SKR.site" }, description: "Get help with SKR.site and the SKR.site Android app." };

const ISSUES = "https://github.com/KREaTOR-Finance/.skr.site/issues";

export default function Page() {
  return (
    <InfoPage>
      <h1>Support</h1>
      <p>Something wrong, confusing or missing? Tell us.</p>

      <h2>Report a problem</h2>
      <p>Open an issue at <a href={ISSUES} target="_blank" rel="noopener">github.com/KREaTOR-Finance/.skr.site/issues</a>. Include the wallet, transaction or .skr name you searched and what you expected to see. Please never post a seed phrase, private key or password. We will never ask for one.</p>

      <h2>Common questions</h2>
      <p><b>Do I need to connect my wallet?</b> Not to browse. Browsing is read-only. A wallet is only asked for when you choose Edit this Passport on a name you own; it signs only the Passport record edits you approve and never moves funds.</p>
      <p><b>How do I change my picture or socials?</b> Open your Passport on skr.site (or yourname.skr.site), tap Edit this Passport, connect the wallet that owns the name, review the summary with the exact deposit and fee, and approve in your wallet.</p>
      <p><b>What does &quot;Best guess&quot; mean?</b> We couldn&apos;t confirm that part from a verified source, such as an official program or token list. Tap the tag to see why, and use &quot;View on Solscan&quot; to check the original.</p>
      <p><b>Where do the numbers come from?</b> Straight from the Solana blockchain, read through Helius and Solana RPC. .skr names come from AllDomains. Token names come from Jupiter&apos;s verified token list. SKR buy-and-burn totals are counted from the official Solana Mobile burn wallet.</p>
      <p><b>A transaction is missing or looks wrong.</b> Very new transactions can take a few seconds to show up. If it still looks wrong, open an issue with the signature.</p>
      <p><b>How do I update the Android app?</b> Through the Solana dApp Store on your Seeker.</p>

      <h2>More</h2>
      <p><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a></p>
    </InfoPage>
  );
}
