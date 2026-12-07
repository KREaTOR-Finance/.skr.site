import type { Metadata } from "next";
import WildcardPassport from "@/app/components/passport/WildcardPassport";
import WildcardNotice from "@/app/components/passport/WildcardNotice";
import { resolveSkrDomain, wildcardKind } from "@/app/lib/resolver";
import { loadSkrProfile } from "@/app/lib/skrProfile";
import { getBalances } from "@/seekerscan/src/api.js";
import { formatRaw } from "@/seekerscan/src/format.js";

export const dynamic = "force-dynamic";

function profileUrl(label: string) {
  return `https://${label}.skr.site`;
}

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  const result = await resolveSkrDomain(name);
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
  const unclaimed = wildcardKind(result) === "unclaimed";
  const title = unclaimed ? `${result.domain} isn't claimed yet` : result.domain;
  const description = unclaimed
    ? `${result.domain} isn't claimed yet. SKR.site is a read-only Seeker Passport and explorer.`
    : (result.message ?? "This .skr name could not be looked up right now.");
  return {
    title: { absolute: `${title} · SKR.site` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "SKR.site", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ResolvePage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const result = await resolveSkrDomain(name);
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
          picture: /^https:\/\//i.test(result.picture ?? "") ? result.picture : undefined,
        }}
      />
    );
  }

  if (kind === "unclaimed") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="This .skr isn't claimed yet"
        body="Nobody owns this name on AllDomains right now. You can look it up in SeekerScan, which explains wallets and transactions in plain words. SKR.site doesn't host websites or let anyone build a page here."
        searchName={result.domain}
      />
    );
  }

  return (
    <WildcardNotice
      domain={result.domain}
      title="This .skr needs a second look"
      body={result.message ?? "We couldn't read this name from Solana just now. Please try again in a moment."}
      searchName={result.status === "invalid" ? undefined : result.domain}
    />
  );
}
