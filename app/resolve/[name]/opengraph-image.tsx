import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { resolveSkrDomain, wildcardKind } from "@/app/lib/resolver";
import { formatSkr, loadSkrProfile } from "@/app/lib/skrProfile";

export const runtime = "nodejs";
export const alt = "Seeker Passport on SKR.site";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function logoSrc() {
  try {
    const bytes = await readFile(join(process.cwd(), "public/brand/raven-s.jpg"));
    return `data:image/jpeg;base64,${bytes.toString("base64")}`;
  } catch {
    return "https://www.skr.site/brand/raven-s.jpg";
  }
}

export default async function OpenGraphImage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const result = await resolveSkrDomain(name);
  const kind = wildcardKind(result);
  const logo = await logoSrc();
  const claimed = kind === "passport" && !!result.owner;
  const profile = claimed
    ? await loadSkrProfile(result.owner!).catch(() => null)
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0a0a0a",
          color: "#e8e8e8",
          padding: "64px 72px",
          fontFamily: "Inter, system-ui, sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: "radial-gradient(60% 80% at 12% 10%, rgba(0,201,167,0.22), transparent 60%)",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={logo} width={88} height={88} style={{ borderRadius: 44 }} alt="" />
          <div style={{ fontSize: 28, fontWeight: 700, color: "#00c9a7", letterSpacing: -0.5 }}>SKR.site</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 72, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05, color: "#f5f5f5" }}>
            {result.domain}
          </div>
          <div style={{ marginTop: 16, fontSize: 32, color: "#b9b9b9" }}>
            {claimed
              ? "Read-only Seeker Passport"
              : kind === "unclaimed"
                ? "This .skr isn't claimed yet"
                : "This .skr needs a second look"}
          </div>
          {claimed && profile ? (
            <div style={{ display: "flex", gap: 36, marginTop: 36, fontSize: 28, color: "#e8e8e8" }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 16, color: "#8a8a8a", textTransform: "uppercase", letterSpacing: 1 }}>SKR</div>
                <div style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>{formatSkr(profile.total)}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 16, color: "#8a8a8a", textTransform: "uppercase", letterSpacing: 1 }}>Staked</div>
                <div style={{ fontFamily: "ui-monospace, monospace", fontWeight: 700 }}>{formatSkr(profile.staked)}</div>
              </div>
              {profile.sgt === "yes" ? (
                <div style={{ display: "flex", alignItems: "flex-end", color: "#00c9a7", fontWeight: 700 }}>SGT HOLDER</div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div style={{ fontSize: 22, color: "#7d7d7d" }}>Never connects · Never signs · View on Solscan</div>
      </div>
    ),
    { ...size },
  );
}
