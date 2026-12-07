// Shared footer. Quantum lives here, not in the main tabs.
export default function Foot({ base = "" }: { base?: string }) {
  return (
    <footer className="ss-foot">
      <span>SKR.site · read-only, never signs</span>
      <nav aria-label="More">
        <a href={`${base}/safety`}>Safety</a>
        <a href={`${base}/quantum`}>Quantum</a>
        <a href={`${base}/privacy`}>Privacy</a>
        <a href={`${base}/support`}>Support</a>
        <a href={`${base}/terms`}>Terms</a>
      </nav>
      <p className="ss-credit">
        Ecosystem views adapted from{" "}
        <a href="https://github.com/busminer/skr-ecosystem-eyes" target="_blank" rel="noopener noreferrer">SKR Eyes</a> by Alex Kosa (MIT).{" "}
        <a href="https://github.com/KREaTOR-Finance/.skr.site/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener noreferrer">Notices</a>
      </p>
    </footer>
  );
}
