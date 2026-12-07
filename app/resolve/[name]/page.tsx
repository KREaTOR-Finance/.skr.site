import type { Metadata } from "next";
import WildcardPassport from "@/app/components/passport/WildcardPassport";
import WildcardNotice from "@/app/components/passport/WildcardNotice";
import { resolveSkrDomain, wildcardKind } from "@/app/lib/resolver";
import { loadSkrProfile } from "@/app/lib/skrProfile";
import { getBalances } from "@/seekerscan/src/api.js";
import { formatRaw } from "@/seekerscan/src/format.js";

export const dynamic = "force-dynamic";

function decodeParam(name: string) {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}


function profileUrl(label: string) {
  return `https://${label}.skr.site`;
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  const result = await resolveSkrDomain(decodeParam(name));
  const url = profileUrl(result.label || name);
  if (wildcardKind(result) === "passport" && result.owner) {
    const title = `${result.domain} · Seeker Passport`;
    const description = `The read-only Seeker Passport for ${result.domain}, built only from on-chain facts. Never connects or signs.`;
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: { title, description, url, siteName: "SKR.site", type: "website" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  const kind = wildcardKind(result);
  const title = kind === "unclaimed"
    ? `${result.domain} isn't claimed yet`
    : kind === "expired"
      ? `${result.domain} has expired`
      : result.domain;
  const description = kind === "unclaimed"
    ? `${result.domain} isn't claimed yet. SKR.site is a read-only Seeker Passport and explorer.`
    : kind === "expired"
      ? `${result.domain} has expired on AllDomains. If it was yours, renew it there.`
      : (result.message ?? "This .skr name could not be looked up right now.");
  return {
    title: { absolute: `${title} · SKR.site` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "SKR.site", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ResolvePage({
  params,
  searchParams,
}: {
  params: Promise<{ name: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV !== "production" && searchParams) {
    const edge = String((await searchParams).edge || "");
    if (edge === "expired") {
      return (
        <WildcardNotice
          domain="demo.skr"
          title="This .skr has expired"
          body="This name was claimed, but it's past its renewal window on AllDomains, so it doesn't have a current owner we can show a Passport for. The Passport always follows whoever currently owns the name. If it was yours, renew it on AllDomains."
          searchName="demo.skr"
          allDomainsLabel="Renew on AllDomains"
        />
      );
    }
    if (edge === "error") {
      return (
        <WildcardNotice
          domain="demo.skr"
          title="We couldn't read this name right now"
          body="Solana or our name lookup is slow or temporarily down. This isn't a problem with the name itself. Please try again in a moment."
          searchName="demo.skr"
          retry
        />
      );
    }
    if (edge === "wrapped") {
      return (
        <WildcardPassport
          facts={{
            name: "demo.skr",
            address: "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa",
            seeker: false,
            liquid: 0,
            staked: 0,
            yieldEarned: 0,
            sol: "—",
            pictureStatus: "missing",
            wrapped: true,
          }}
        />
      );
    }
    if (edge === "wrapped-unknown") {
      return (
        <WildcardNotice
          domain="demo.skr"
          title="This wrapped name needs a second look"
          body="This name is wrapped as an NFT, but we couldn't read who holds it right now. Records can't be edited while it's wrapped. Try again in a moment, or unwrap it on AllDomains."
          searchName="demo.skr"
          allDomainsLabel="Unwrap on AllDomains"
          retry
        />
      );
    }
  }

  const { name } = await params;
  const result = await resolveSkrDomain(decodeParam(name));
  const kind = wildcardKind(result);

  if (kind === "passport" && result.owner) {
    const [profile, sol] = await Promise.all([
      loadSkrProfile(result.owner).catch(() => ({
        wallet: result.owner!,
        liquid: 0,
        staked: 0,
        yieldEarned: 0,
        unstaking: 0,
        total: 0,
        guardian: null,
        cooldownEndsAt: null,
        isSeeker: false,
        updatedAt: 0,
        unavailable: true,
      })),
      getBalances(result.owner)
        .then((b) => formatRaw(b.lamports, 9, { maxFraction: 3 }))
        .catch(() => "—"),
    ]);
    // Published URL records, if any, are ignored: name.skr.site always shows this Passport.
    return (
      <WildcardPassport
        facts={{
          name: result.domain,
          address: result.owner,
          seeker: !!profile.isSeeker,
          liquid: profile.liquid,
          staked: profile.staked,
          yieldEarned: profile.yieldEarned,
          sol,
          picture: result.picture,
          pictureStatus: result.pictureStatus ?? (result.picture ? "ok" : "missing"),
          renewalWindow: result.renewalWindow,
          wrapped: result.wrapped,
        }}
      />
    );
  }

  if (kind === "unclaimed") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="This .skr isn't claimed yet"
        body="Nobody owns this name on AllDomains right now. You can look it up in SeekerScan, which explains wallets and transactions in plain words. If you want the name, claim it on AllDomains. SKR.site doesn't host websites or sell names."
        searchName={result.domain}
        allDomainsLabel="Look this name up on AllDomains"
      />
    );
  }

  if (kind === "expired") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="This .skr has expired"
        body="This name was claimed, but it's past its renewal window on AllDomains, so it doesn't have a current owner we can show a Passport for. The Passport always follows whoever currently owns the name. If it was yours, renew it on AllDomains."
        searchName={result.domain}
        allDomainsLabel="Renew on AllDomains"
      />
    );
  }

  if (result.wrapped && !result.owner) {
    return (
      <WildcardNotice
        domain={result.domain}
        title="This wrapped name needs a second look"
        body="This name is wrapped as an NFT, but we couldn't read who holds it right now. Records can't be edited while it's wrapped. Try again in a moment, or unwrap it on AllDomains."
        searchName={result.domain}
        allDomainsLabel="Unwrap on AllDomains"
        retry
      />
    );
  }

  if (result.status === "invalid") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="That isn't a valid .skr name"
        body={result.message ?? "Names use letters, numbers and hyphens, and can be up to 63 characters. Check the spelling and try again, or search on SKR.site."}
      />
    );
  }

  return (
    <WildcardNotice
      domain={result.domain}
      title="We couldn't read this name right now"
      body="Solana or our name lookup is slow or temporarily down. This isn't a problem with the name itself. Please try again in a moment."
      searchName={result.domain}
      retry
    />
  );
}
