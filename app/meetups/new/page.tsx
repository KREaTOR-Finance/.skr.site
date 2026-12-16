import type { Metadata } from "next";
import CreateEvent from "@/app/components/meetups/CreateEvent";

export const metadata: Metadata = { title: { absolute: "New meetup · SKR.site" } };

export default function Page() {
  return <CreateEvent />;
}
