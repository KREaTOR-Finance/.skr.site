import Link from "next/link";

// Top bar shared by the explorer, metrics and Passport. Plain links so it works without JS.
export default function AppNav({ active }: { active: "scan" | "metrics" | "passport" | "info" }) {
  const tab = (id: string, href: string, label: string) => (
    <Link className={`ss-tab${active === id ? " on" : ""}`} href={href} aria-current={active === id ? "page" : undefined}>{label}</Link>
  );
  return (
    <header className="top ss-top">
      <Link className="brand" href="/#/" aria-label="SKR.site home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/raven-s.jpg" alt="" />
        <span className="display">SKR.site</span>
      </Link>
      <nav className="ss-tabs" aria-label="Sections">
        {tab("scan", "/#/", "Scan")}
        {tab("metrics", "/#/metrics", "Metrics")}
        {tab("passport", "/passport", "Passport")}
      </nav>
    </header>
  );
}
