import type { Metadata } from "next";
import Ecosystem from "@/app/components/seekerscan/Ecosystem";

export const metadata: Metadata = {
  title: { absolute: "Seeker Ecosystem · SKR.site" },
  description: "How SKR staking and Guardians work, plus live SKR buy-and-burn numbers read from Solana. Read-only.",
};

export default function Page() {
  return <Ecosystem />;
}
