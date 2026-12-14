import type { Metadata } from "next";
import SeekerScan from "@/app/components/seekerscan/SeekerScan";

export const metadata: Metadata = {
  title: { absolute: "SeekerScan · SKR.site" },
  description: "Any Solana wallet, transaction or .skr name in plain words. Read-only.",
};

export default function Page() {
  return <SeekerScan />;
}
