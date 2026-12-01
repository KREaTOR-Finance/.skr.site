// .skr names through AllDomains (the ANS program). Forward: name -> owner wallet. Reverse: wallet -> .skr names.
import { Connection, PublicKey } from "@solana/web3.js";
import { TldParser } from "@onsol/tldparser";
import { bridgedFetch } from "./net.js";
import { rpcUrl } from "./api.js";

const cache = new Map();
function parser() {
  const url = rpcUrl();
  if (!cache.has(url)) cache.set(url, new TldParser(new Connection(url, { commitment: "confirmed", fetch: bridgedFetch })));
  return cache.get(url);
}

export async function resolveSkr(name) {
  const domain = name.endsWith(".skr") ? name : `${name}.skr`;
  try {
    const owner = await parser().getOwnerFromDomainTld(domain);
    return owner ? owner.toBase58() : null;
  } catch (e) {
    if (/reading 'owner'|Unable to find|could not find/i.test(String(e?.message))) return null;
    throw e;
  }
}

const reverseCache = new Map();
export async function reverseSkr(address) {
  if (reverseCache.has(address)) return reverseCache.get(address);
  const p = (async () => {
    try {
      const list = await parser().getParsedAllUserDomainsFromTld(new PublicKey(address), "skr");
      const names = (list || []).map((d) => d.domain).filter(Boolean).sort((a, b) => a.length - b.length);
      return names[0] || null;
    } catch {
      return null;
    }
  })();
  reverseCache.set(address, p);
  return p;
}
