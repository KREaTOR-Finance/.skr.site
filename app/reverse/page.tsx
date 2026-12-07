import Image from "next/image";
import Link from "next/link";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";
import { isSolanaPubkey, normalizeSkrDomain, resolveSkrDomain, reverseResolveWallet } from "@/app/lib/resolver";

export default async function ReversePage({
  searchParams,
}: {
  searchParams: Promise<{ wallet?: string }>;
}) {
  const { wallet = "" } = await searchParams;
  const query = wallet.trim();
  const looksLikeWallet = query ? isSolanaPubkey(query) : false;
  const nameQuery = query && !looksLikeWallet ? normalizeSkrDomain(query) : null;
  const nameResult = nameQuery ? await resolveSkrDomain(query) : null;
  const result = query && (looksLikeWallet || !nameQuery) ? await reverseResolveWallet(query) : null;

  return (
    <main className="resolver-shell">
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <SiteHeader />

      <section className="panel card-glow resolver-card">
        <Image src="/brand/skr-logo.jpg" alt="SKR.site raven logo" width={78} height={78} className="hero-logo brand-logo" />
        <span className="chip">Find a .skr</span>
        <h1>Find a .skr Passport</h1>
        <p>Search by Solana wallet or by a .skr name to open that name&apos;s read-only Passport.</p>

        <form className="reverse-form" action="/reverse">
          <label className="field">
            Wallet or .skr name
            <input name="wallet" defaultValue={wallet} placeholder="Wallet address or name.skr" />
          </label>
          <button className="btn btn-primary" type="submit">Find profile</button>
        </form>

        {nameResult && (
          <div className="resolver-result">
            {nameResult.owner ? (
              <>
                <span className="chip">Passport</span>
                <h2>{nameResult.domain}</h2>
                <p>Open the read-only Seeker Passport for this name.</p>
                <div className="wallet-box">
                  <strong>Name</strong>
                  <span>{nameResult.domain}</span>
                  <strong>Wallet</strong>
                  <span className="mono">{nameResult.owner}</span>
                </div>
                <div className="row">
                  <a className="btn btn-primary" href={`https://${nameResult.label}.skr.site`}>Open Passport</a>
                  <a className="btn btn-ghost" href={`https://www.skr.site/#/skr/${nameResult.domain}`}>See activity in SeekerScan</a>
                </div>
              </>
            ) : (
              <>
                <span className="chip">Not claimed</span>
                <h2>{nameResult.domain}</h2>
                <p>{nameResult.message ?? "This .skr isn't claimed yet."}</p>
                <div className="row">
                  <a className="btn btn-primary" href={`https://www.skr.site/#/skr/${nameResult.domain}`}>Search in SeekerScan</a>
                  <Link className="btn btn-ghost" href="/reverse">Search again</Link>
                </div>
              </>
            )}
          </div>
        )}

        {result && (
          <div className="resolver-result">
            {result.status === "found" ? (
              <>
                <span className="chip">Name found</span>
                <h2>{result.domain}</h2>
                <p>This wallet is connected to a .skr name. Open its read-only Passport.</p>
                <div className="wallet-box">
                  <strong>Wallet</strong>
                  <span className="mono">{result.wallet}</span>
                  {result.domains.length > 1 ? <small>{result.domains.length} .skr names found</small> : <small>Primary name ready</small>}
                </div>
                <div className="row">
                  {result.profileUrl ? <a className="btn btn-primary" href={result.profileUrl}>Open Passport</a> : null}
                  {result.domain ? <a className="btn btn-ghost" href={`https://www.skr.site/#/skr/${result.domain}`}>See activity in SeekerScan</a> : null}
                </div>
              </>
            ) : (
              <>
                <span className="chip">No match yet</span>
                <h2>No .skr name was found for this wallet yet</h2>
                <p>{result.message}</p>
                <div className="row">
                  <a className="btn btn-primary" href="https://www.skr.site/#/">Search in SeekerScan</a>
                  <Link className="btn btn-ghost" href="/reverse">Try another wallet</Link>
                </div>
              </>
            )}
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  );
}
