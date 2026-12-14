import type { Metadata } from "next";
import WildcardPassport from "@/app/components/passport/WildcardPassport";
import WildcardNotice from "@/app/components/passport/WildcardNotice";
import { resolveSkrDomain, wildcardKind } from "@/app/lib/resolver";
import { loadSkrProfile } from "@/app/lib/skrProfile";
import { getBalances } from "@/seekerscan/src/api.js";
import { formatRaw } from "@/seekerscan/src/format.js";
import { earnedFromProfile } from "@/app/lib/passportEarned";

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
    const description = `The Seeker Passport for ${result.domain}, from on-chain facts. Read-only.`;
    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: { title, description, url, siteName: "SKR.site", type: "website" },
      twitter: { card: "summary_large_image", title, description },
    };
  }
  const kind = wildcardKind(result);
  const title = kind === "unclaimed" ? `${result.domain} isn't claimed yet` : result.domain;
  const description = kind === "unclaimed"
    ? `${result.domain} isn't claimed yet.`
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
        sgt: "unknown" as const,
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
          sgt: profile.sgt === "yes",
          liquid: profile.liquid,
          staked: profile.staked,
          yieldEarned: profile.yieldEarned,
          sol,
          picture: result.picture,
          pictureStatus: result.pictureStatus ?? (result.picture ? "ok" : "missing"),
          earned: earnedFromProfile({
            name: result.domain,
            address: result.owner,
            sgt: profile.sgt,
            liquid: profile.liquid,
            staked: profile.staked,
            yieldEarned: profile.yieldEarned,
            sol,
            picture: result.picture,
          }).earned,
        }}
      />
    );
  }

  if (kind === "unclaimed") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="Not claimed yet"
        body="Nobody owns this name yet."
        searchName={result.domain}
        allDomainsLabel="Claim it on AllDomains"
      />
    );
  }

  if (result.status === "invalid") {
    return (
      <WildcardNotice
        domain={result.domain}
        title="Not a valid .skr name"
        body={result.message ?? "Letters, numbers and hyphens only, up to 63 characters."}
      />
    );
  }

  return (
    <WildcardNotice
      domain={result.domain}
      title="Couldn't read this name"
      body="Solana is slow right now. Try again in a moment."
      searchName={result.domain}
      retry
    />
  );
}
