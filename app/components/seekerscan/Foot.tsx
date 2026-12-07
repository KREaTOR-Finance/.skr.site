// Shared footer. Quantum lives here, not in the main tabs.
export default function Foot({ base = "" }: { base?: string }) {
  return (
    <footer className="ss-foot">
      <span>SKR.site · read-only browsing, signs only Passport edits you approve, never moves funds</span>
      <nav aria-label="More">
        <a href={`${base}/safety`}>Safety</a>
        <a href={`${base}/quantum`}>Quantum</a>
        <a href={`${base}/privacy`}>Privacy</a>
        <a href={`${base}/support`}>Support</a>
        <a href={`${base}/terms`}>Terms</a>
      </nav>
      <p className="ss-credit">Independent, not affiliated with Solana Foundation or Solana Mobile.</p>
    </footer>
  );
}
