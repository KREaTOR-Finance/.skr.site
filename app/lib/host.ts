const ROOT_HOSTS = new Set(["skr.site", "www.skr.site", "localhost", "127.0.0.1"]);

/** DNS label max (RFC 1035). A longer label cannot be a valid name.skr.site host.
 *  AllDomains does not document a different .skr limit; hashed names have no
 *  shorter cap in @onsol/tldparser, so we use the DNS/hosting limit everywhere. */
export const SKR_LABEL_MAX = 63;
export const SKR_LABEL_RE = new RegExp(`^[a-z0-9-]{1,${SKR_LABEL_MAX}}$`);

export function normalizeSkrLabel(value: string): string | null {
  const lower = value.trim().toLowerCase().replace(/\.skr$/, "");
  if (!SKR_LABEL_RE.test(lower)) return null;
  return lower;
}

export function extractSkrLabelFromHost(hostHeader: string | null): string | null {
  if (!hostHeader) return null;
  const host = hostHeader.split(":")[0]?.toLowerCase() ?? "";
  if (ROOT_HOSTS.has(host)) return null;
  if (!host.endsWith(".skr.site")) return null;
  return normalizeSkrLabel(host.replace(/\.skr\.site$/, ""));
}
