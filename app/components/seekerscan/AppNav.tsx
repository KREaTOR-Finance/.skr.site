import Link from "next/link";

// Header, safety line and the bottom tab bar shared by every page: Ecosystem / SeekerScan / Passport (plus Meetups in devnet testing).
// On a wildcard host pass base="https://www.skr.site" so links leave the subdomain and open the real app.
type Active = "ecosystem" | "scan" | "passport" | "meetups" | "info";
// Meetups (devnet test round) only show when the build sets NEXT_PUBLIC_MEETUPS_CLUSTER=devnet.
const MEETUPS_ON = process.env.NEXT_PUBLIC_MEETUPS_CLUSTER === "devnet";

const ICONS: Record<string, React.ReactNode> = {
  ecosystem: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" /><circle cx="5" cy="6" r="1.8" /><circle cx="19" cy="6" r="1.8" /><circle cx="5" cy="18" r="1.8" /><circle cx="19" cy="18" r="1.8" />
      <path d="m6.4 7.2 3.4 3M17.6 7.2l-3.4 3M6.4 16.8l3.4-3M17.6 16.8l-3.4-3" />
    </svg>
  ),
  scan: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" />
    </svg>
  ),
  passport: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="11" r="2.2" /><path d="M6.5 16c.6-1.5 1.5-2.2 2.5-2.2s1.9.7 2.5 2.2M14.5 10h4M14.5 13.5h3" />
    </svg>
  ),
  meetups: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" strokeDasharray="3 2.4" /><circle cx="12" cy="12" r="5" /><path d="M10 12.2l1.4 1.4 2.8-2.9" />
    </svg>
  ),
};

export function SafetyLine({ base = "" }: { base?: string }) {
  return (
    <p className="ss-safety">
      <b>Read-only browsing.</b> Never asks for a seed phrase or private key. It signs only Passport record edits you approve, and never moves funds.{" "}
      <a href={`${base}/safety`}>Why it&apos;s safe</a>
    </p>
  );
}

export default function AppNav({ active, base = "" }: { active: Active; base?: string }) {
  const href = (path: string) => `${base}${path}`;
  const tab = (id: Exclude<Active, "info">, path: string, label: string) => {
    const on = active === id;
    const props = { className: `ss-tab${on ? " on" : ""}`, "aria-current": on ? ("page" as const) : undefined };
    const inner = (<>{ICONS[id]}<span>{label}</span></>);
    return base ? <a {...props} href={href(path)}>{inner}</a> : <Link {...props} href={href(path)}>{inner}</Link>;
  };
  const brand = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${base}/brand/raven-s.jpg`} alt="" />
      <span className="display">SKR.site</span>
    </>
  );
  return (
    <>
      <header className="top ss-top">
        {base ? (
          <a className="brand" href={href("/")} aria-label="SKR.site home">{brand}</a>
        ) : (
          <Link className="brand" href="/" aria-label="SKR.site home">{brand}</Link>
        )}
        <a className="ss-safe-chip" href={href("/safety")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
          Read-only
        </a>
      </header>
      <SafetyLine base={base} />
      <nav className="ss-tabbar" aria-label="Sections">
        {tab("ecosystem", "/ecosystem", "Ecosystem")}
        {tab("scan", "/", "SeekerScan")}
        {tab("passport", "/passport", "Passport")}
        {MEETUPS_ON ? tab("meetups", "/meetups", "Meetups") : null}
      </nav>
    </>
  );
}
