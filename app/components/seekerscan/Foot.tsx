// Shared footer: one safety line, links, credits and the not-affiliated line. Quantum lives here, not in the main tabs.
export default function Foot({ base = "" }: { base?: string }) {
  return (
    <footer className="ss-foot">
      <span>Read-only. Signs only Passport edits you approve. Never moves funds.</span>
      <nav aria-label="More">
        <a href={`${base}/safety`}>Safety</a>
        <a href={`${base}/privacy`}>Privacy</a>
        <a href={`${base}/support`}>Support</a>
        <a href={`${base}/terms`}>Terms</a>
        <a href={`${base}/quantum`}>Quantum</a>
      </nav>
      <p className="ss-credit">Data: Helius, AllDomains, Solana Mobile, Jupiter. Independent, not affiliated with Solana Foundation or Solana Mobile.</p>
    </footer>
  );
}
