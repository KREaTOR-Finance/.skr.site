import { NextRequest, NextResponse } from "next/server";
import { extractSkrLabelFromHost } from "@/app/lib/host";
import { RESERVED_SLUGS, SLUG_RE } from "@/app/lib/meetups/rules";

export function proxy(request: NextRequest) {
  const label = extractSkrLabelFromHost(request.headers.get("host"));
  if (!label) return NextResponse.next();

  const url = request.nextUrl.clone();
  if (url.pathname === "/" || url.pathname === "") {
    url.pathname = `/resolve/${label}`;
    return NextResponse.rewrite(url);
  }

  // Host a meetup: <name>.skr.site/<event-slug> shows that host's event page. Only a single path segment that is a
  // valid event slug and not one of skr.site's own paths; everything else passes through unchanged, as before.
  const slug = url.pathname.replace(/^\/|\/$/g, "");
  if (SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug)) {
    url.pathname = `/m/${label}/${slug}`;
    return NextResponse.rewrite(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|seeker).*)"],
};
