import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = {
  title: { absolute: "Why it's safe · SKR.site" },
  description: "SKR.site is read-only: it never asks for a seed phrase, private key or signature, and can't move funds.",
};

export default function Page() {
  return (
    <InfoPage>
      <h1>Why it&apos;s safe to look</h1>
      <p className="updated">Last checked: December 6, 2026</p>
      <p>SKR.site only reads public Solana information and shows it in plain words. Here is exactly what that means.</p>
      <ul>
        <li><b>Read-only.</b> We read public data. We don&apos;t write anything to Solana.</li>
        <li><b>No secrets.</b> SKR.site never asks for a seed phrase, a private key or a signature. Anyone who asks you for those, even in our name, is not us.</li>
        <li><b>No wallet connection needed.</b> You type a name or an address. There is no connect button.</li>
        <li><b>Can&apos;t move funds.</b> There is nothing here that can send, swap or approve a transaction.</li>
        <li><b>Where the data comes from.</b> Public Solana data read through Helius, .skr names from AllDomains, and Solana Mobile&apos;s official skr-domain and skr-genesis-token packages.</li>
      </ul>
      <h2>What this does not mean</h2>
      <p>We don&apos;t say that Solana, SKR or any token, app or wallet is safe. Read-only means this site can&apos;t hurt your wallet. It is not advice about what to buy, hold or trust. Links such as View on Solscan or AllDomains open other sites with their own rules.</p>
      <h2>Check it yourself</h2>
      <p>Every Passport and explanation links to Solscan, so you can see the same facts on an independent explorer. See also our <a href="/privacy">Privacy Policy</a>.</p>
    </InfoPage>
  );
}
