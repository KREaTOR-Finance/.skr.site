import type { Metadata } from "next";
import Passport from "@/app/components/passport/Passport";

export const metadata: Metadata = {
  title: { absolute: "Seeker Passport · SKR.site" },
  description: "A 3D Seeker Passport made only from on-chain facts: your .skr name, the Seeker check and your SKR. Read-only.",
};

export default function Page() {
  return <Passport />;
}
