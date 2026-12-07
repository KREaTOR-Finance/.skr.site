import type { Metadata } from "next";
import SeekerScan from "@/app/components/seekerscan/SeekerScan";

export const metadata: Metadata = {
  title: { absolute: "SKR.site · SeekerScan, SKR metrics and Passport" },
  description: "Every Solana transaction in plain words, live SKR buy-and-burn metrics and your Seeker Passport. Read-only browsing; it signs only Passport edits you approve and never moves funds.",
  applicationName: "SKR.site",
};

export default function Page() {
  return <SeekerScan />;
}
