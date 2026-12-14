import type { Metadata } from "next";
import Home from "@/app/components/passport/Home";

export const metadata: Metadata = {
  title: { absolute: "SKR.site · Your Seeker Passport" },
  description: "Your on-chain Seeker Passport, SeekerScan and live SKR metrics. Read-only.",
  applicationName: "SKR.site",
};

export default function Page() {
  return <Home />;
}
