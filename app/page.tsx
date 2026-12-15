import type { Metadata } from "next";
import Home from "@/app/components/passport/Home";

export const metadata: Metadata = {
  title: { absolute: "SKR.site · Your Seeker Passport" },
  description: "Your on-chain Seeker Passport and SeekerScan, the plain-language explainer. Read-only.",
  applicationName: "SKR.site",
};

export default function Page() {
  return <Home />;
}
