import type { Metadata } from "next";
import MeetupsHub from "@/app/components/meetups/MeetupsHub";

export const metadata: Metadata = { title: { absolute: "Meetups · SKR.site" }, description: "Host a meetup. Guests register and get stamped at the door." };

export default function Page() {
  return <MeetupsHub />;
}
