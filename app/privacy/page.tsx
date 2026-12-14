import type { Metadata } from "next";
import InfoPage from "@/app/components/InfoPage";

export const metadata: Metadata = { title: { absolute: "Privacy Policy · SKR.site" }, description: "What SKR.site and the SKR.site Android app collect (almost nothing) and why." };

export default function Page() {
  return (
    <InfoPage>
      <h1>Privacy Policy</h1>
      <p className="updated">Last updated: December 7, 2026</p>
      <p className="tldr"><b>In short:</b> no accounts, no ads, no trackers, no selling data, and no search history. Browsing never touches your wallet. Searches read public Solana data through our server.</p>
      <p>This policy covers the website at skr.site, every <code>name.skr.site</code> address (each one shows that name&apos;s read-only Passport, built only from public on-chain facts), and the SKR.site Android app (package <code>site.skr.seekerscan</code>), which shows the same website. Both are run by Thomas Cash / KREaTOR (&quot;we&quot;). SKR.site does not host websites or other content that people upload.</p>

      <h2>The short version</h2>
      <ul>
        <li>No accounts, no sign-up, no email or phone number.</li>
        <li>Browsing never connects to your wallet. If you choose to edit your own Passport on skr.site or in the app, your wallet shares only its public address with us so we can check it owns the name and prepare the record update. Your wallet signs; we never see your keys.</li>
        <li>No ads, no advertising trackers, no selling or sharing of personal data.</li>
        <li>We don&apos;t keep a history of what you search.</li>
      </ul>

      <h2>What happens when you search</h2>
      <p>When you type a wallet address, a transaction signature or a .skr name, your browser or the app sends it to skr.site. Our server then looks up public Solana blockchain data about it from these providers:</p>
      <ul>
        <li><a href="https://www.helius.dev/privacy-policy" target="_blank" rel="noopener">Helius</a> (Solana data and parsed transactions)</li>
        <li>Solana RPC nodes, including the public Solana Foundation endpoint</li>
        <li>Solana Mobile&apos;s official open-source packages (skr-domain and skr-genesis-token), which read .skr names and the Seeker Genesis Token from Solana through the same providers</li>
        <li><a href="https://alldomains.id" target="_blank" rel="noopener">AllDomains</a>, read from the Solana blockchain, for .skr names</li>
      </ul>
      <p>Those providers see our server&apos;s request, not your device. Blockchain data is public by nature: anyone can read the same information on any Solana explorer. &quot;View on Solscan&quot; links open solscan.io, which has its own privacy policy.</p>

      <h2>Logs</h2>
      <p>skr.site is hosted on <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noopener">Vercel</a>. Like any web host, Vercel keeps short-lived technical logs (such as IP address, time and the page or API address requested) to run and protect the service. We use them only to fix problems and stop abuse, and we don&apos;t combine them with anything else. To limit abuse we briefly count requests per IP address in memory; that count is not stored.</p>

      <h2>Stored on your device</h2>
      <p>The Passport remembers the last name you looked up and the card color you picked, in your browser&apos;s or the app&apos;s local storage. It never leaves your device. Clearing site data, or the app&apos;s storage in Android settings, removes it.</p>

      <h2>The Android app</h2>
      <p>The app asks for Internet access, network state (added by the official Mobile Wallet Adapter library) and, from version 2.0.1, vibrate for optional haptic feedback. Its short interface sounds are built in, so playing them needs no download and no extra permission. It doesn&apos;t read your contacts, location, files, camera or microphone. It only talks to your wallet when you choose to edit your own Passport, and it contains no keys or secrets. Sound and haptics can be switched off in the app&apos;s Settings.</p>

      <h2>Deleting your data</h2>
      <p>Because there are no accounts and we don&apos;t store searches, there is nothing on our side to delete. If you think we hold something about you, contact us and we&apos;ll look into it and remove it.</p>

      <h2>Children</h2>
      <p>SKR.site is not directed at children under 13 and does not knowingly collect information from them.</p>

      <h2>Changes</h2>
      <p>If this policy changes, we&apos;ll update this page and the date at the top.</p>

      <h2>Contact</h2>
      <p>See the <a href="/support">Support page</a>.</p>
    </InfoPage>
  );
}
