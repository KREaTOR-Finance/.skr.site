// Shared footer: one short row of links, then the small not-affiliated line. Quantum lives here, not in the main tabs.
export default function Foot({ base = "" }: { base?: string }) {
  return (
    <footer className="ss-foot">
      <nav aria-label="More">
        <a href={`${base}/safety`}>Safety</a>
        <a href={`${base}/privacy`}>Privacy</a>
        <a href={`${base}/support`}>Support</a>
        <a href={`${base}/terms`}>Terms</a>
        <a href={`${base}/quantum`}>Quantum</a>
      </nav>
      <p className="ss-credit">Independent, not affiliated with Solana Foundation or Solana Mobile.</p>
    </footer>
  );
}
