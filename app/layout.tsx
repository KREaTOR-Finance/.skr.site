import type { Metadata } from "next";
import { JetBrains_Mono, Outfit, Syne } from "next/font/google";
import "./globals.css";

// Brand kit: Syne 800 for headlines only, Outfit for body and UI, JetBrains Mono for numbers and addresses.
const syne = Syne({ subsets: ["latin"], weight: ["800"], variable: "--font-syne", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jbmono", display: "swap" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://skr.site");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SKR.site",
    template: "%s · SKR.site",
  },
  description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only browsing; it signs only Passport edits you approve and never moves funds.",
  applicationName: "SKR.site",
  icons: {
    icon: "/icon.jpg",
  },
  openGraph: {
    title: "SKR.site",
    description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only browsing; it signs only Passport edits you approve and never moves funds.",
    images: [{ url: "/brand/raven-s.jpg", width: 512, height: 512, alt: "SKR.site raven logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "SKR.site",
    description: "Every Solana transaction in plain words, live SKR metrics and your Seeker Passport. Read-only browsing; it signs only Passport edits you approve and never moves funds.",
    images: ["/brand/raven-s.jpg"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${syne.variable} ${outfit.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
