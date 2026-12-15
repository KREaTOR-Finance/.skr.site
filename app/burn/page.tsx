import type { Metadata } from "next";
import BuyBurn from "@/app/components/seekerscan/BuyBurn";

export const metadata: Metadata = {
  title: { absolute: "SKR buy & burn · SKR.site" },
  description: "Solana Mobile's daily SKR buy and burn, counted from Solana. Read-only.",
};

export default function Page() {
  return <BuyBurn />;
}
