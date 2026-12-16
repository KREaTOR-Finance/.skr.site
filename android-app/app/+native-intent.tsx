// Turns links that open the app into screens:
//   https://<name>.skr.site/<slug>        → the meetup (App Link; the door QR uses this form)
//   https://www.skr.site/m/<name>/<slug>  → the meetup
//   skrsite://m/<name>/<slug>?c=CODE       → the meetup (fallback "Open in app" link)
// Anything else on a <name>.skr.site host opens that Passport. Unknown links open the app's home.
import { SLUG_RE, RESERVED_SLUGS } from '@/lib/meetups/rules'

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (!/^https?:\/\//i.test(path)) return path
    const u = new URL(path)
    const host = u.hostname.toLowerCase()
    const seg = u.pathname.split('/').filter(Boolean)
    const c = u.searchParams.get('c')
    const qs = c ? `?c=${encodeURIComponent(c)}` : ''
    if (seg[0] === 'm' && seg.length === 3) return `/m/${seg[1].toLowerCase()}/${seg[2].toLowerCase()}${qs}`
    const m = host.match(/^([a-z0-9-]{1,63})\.skr\.site$/)
    if (m && m[1] !== 'www') {
      const slug = (seg[0] ?? '').toLowerCase()
      if (seg.length === 1 && SLUG_RE.test(slug) && !RESERVED_SLUGS.has(slug)) return `/m/${m[1]}/${slug}${qs}`
      return `/?name=${m[1]}.skr`
    }
    return '/'
  } catch {
    return '/'
  }
}
