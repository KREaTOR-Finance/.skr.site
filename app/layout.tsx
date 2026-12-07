import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://skr.site");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SKR.site",
    template: "%s · SKR.site",
  },
  description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only: never connects or signs.",
  applicationName: "SKR.site",
  icons: {
    icon: "/icon.jpg",
  },
  openGraph: {
    title: "SKR.site",
    description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only: never connects or signs.",
    images: [{ url: "/brand/raven-s.jpg", width: 512, height: 512, alt: "SKR.site raven logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SKR.site",
    description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only: never connects or signs.",
    images: ["/brand/raven-s.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/jetbrains-mono-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
