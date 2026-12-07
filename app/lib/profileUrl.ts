// Light helper that is safe in client components (no RPC code).
export function publicProfileUrl(domain: string): string {
  return `https://${domain.replace(/\.skr$/, "")}.skr.site`;
}
