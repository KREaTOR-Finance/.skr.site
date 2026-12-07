import Link from "next/link";

// Top bar shared by the explorer, metrics, Passport and name.skr.site pages.
// On a wildcard host pass base="https://www.skr.site" so tabs leave the subdomain
// and open the real app, not a half-routed copy of it.
export default function AppNav({
  active,
  base = "",
}: {
  active: "scan" | "metrics" | "passport" | "info";
  base?: string;
}) {
  const href = (path: string) => `${base}${path}`;
  const tab = (id: string, path: string, label: string) => {
    const to = href(path);
    const on = active === id;
    const props = { className: `ss-tab${on ? " on" : ""}`, "aria-current": on ? ("page" as const) : undefined };
    return base ? <a {...props} href={to}>{label}</a> : <Link {...props} href={to}>{label}</Link>;
  };
  const home = href("/#/");
  return (
    <header className="top ss-top">
      {base ? (
        <a className="brand" href={home} aria-label="SKR.site home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${base}/brand/raven-s.jpg`} alt="" />
          <span className="display">SKR.site</span>
        </a>
      ) : (
        <Link className="brand" href={home} aria-label="SKR.site home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/raven-s.jpg" alt="" />
          <span className="display">SKR.site</span>
        </Link>
      )}
      <nav className="ss-tabs" aria-label="Sections">
        {tab("scan", "/#/", "Scan")}
        {tab("metrics", "/#/metrics", "Metrics")}
        {tab("passport", "/passport", "Passport")}
      </nav>
    </header>
  );
}
