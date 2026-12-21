import type { Metadata } from "next";
import EventPage from "@/app/components/meetups/EventPage";

type Params = { label: string; slug: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { label, slug } = await params;
  return { title: { absolute: `${slug} by ${label}.skr · SKR.site meetups` }, description: "A community meetup on SKR.site. Register, check in at the door, get the stamp on your Passport." };
}

export default async function Page({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ c?: string | string[] }> }) {
  const { label, slug } = await params;
  const { c } = await searchParams;
  return <EventPage label={label.toLowerCase()} slug={slug.toLowerCase()} initialCode={typeof c === "string" ? c.slice(0, 12) : ""} />;
}
