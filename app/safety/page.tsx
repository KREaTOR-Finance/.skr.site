import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = {
  title: { absolute: "Why it's safe · SKR.site" },
  description: "Browsing SKR.site is read-only. It signs only Passport record edits you approve. It never moves funds or tokens and never holds custody.",
};

export default function Page() {
  return (
    <InfoPage>
      <h1>Why it&apos;s safe to look</h1>
      <p className="updated">Last checked: December 7, 2026</p>
      <p>Browsing is read-only. It signs only Passport record edits you approve. It never moves funds. Here is exactly what that means.</p>
      <ul>
        <li><b>Read-only browsing.</b> We read public data. The only thing that can ever be written to Solana is your own Passport record update, signed by your wallet when you approve it.</li>
        <li><b>No secrets.</b> SKR.site never asks for a seed phrase or a private key. Anyone who asks you for those, even in our name, is not us.</li>
        <li><b>Browsing is read-only.</b> Looking up names, wallets, transactions and Passports never connects a wallet or asks for a signature.</li>
        <li><b>Editing your own Passport.</b> On skr.site, yourname.skr.site and in the SKR.site Android app, the owner of a .skr name can edit its Passport records (picture and social links). Your wallet (for example Seed Vault) is asked to sign only the AllDomains record updates you approve, after a plain summary of what changes and the SOL record deposit and network fee. The transaction is checked to contain only AllDomains record instructions and a compute budget, so it never sends funds or tokens to anyone. SKR.site never holds keys or custody, and never signs on a server.</li>
        <li><b>No wallet connection needed to browse.</b> You type a name or an address. A wallet is only asked for when you choose to edit your own Passport.</li>
        <li><b>Can&apos;t move funds.</b> Nothing here can send, swap or approve token or SOL transfers. A new Passport record holds a small SOL rent deposit in the record&apos;s own account on Solana, plus the network fee; both are shown before you approve, and nothing is paid to SKR.site or anyone else.</li>
        <li><b>Where the data comes from.</b> Public Solana data read through Helius, .skr names from AllDomains, and Solana Mobile&apos;s official skr-domain and skr-genesis-token packages.</li>
      </ul>
      <h2>What this does not mean</h2>
      <p>We don&apos;t say that Solana, SKR or any token, app or wallet is safe. Read-only browsing means looking things up can&apos;t touch your wallet. It is not advice about what to buy, hold or trust. Links such as View on Solscan or AllDomains open other sites with their own rules.</p>
      <h2>Check it yourself</h2>
      <p>Every Passport and explanation links to Solscan, so you can see the same facts on an independent explorer. See also our <a href="/privacy">Privacy Policy</a>.</p>
    </InfoPage>
  );
}
