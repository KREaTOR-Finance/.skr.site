import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import badge from "./fixtures/stamp-seeker-summer-badge.json";

vi.mock("../app/lib/resolver", () => ({
  isSolanaPubkey: (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && !s.endsWith(".skr"),
  normalizeSkrDomain: (s: string) => {
    const label = s.trim().toLowerCase().replace(/\.skr$/, "");
    return /^[a-z0-9-]{1,63}$/.test(label) && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) ? { label, domain: `${label}.skr` } : null;
  },
  resolveSkrDomain: vi.fn(async (s: string) =>
    s.toLowerCase().startsWith("moneysauce")
      ? { status: "published", label: "moneysauce", domain: "moneysauce.skr", owner: OWNER }
      : { status: "empty", label: "nobody", domain: "nobody.skr" },
  ),
  reverseResolveWallet: vi.fn(async () => ({ status: "found", wallet: OWNER, domain: "moneysauce.skr", domains: ["moneysauce.skr"] })),
}));

const OWNER = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa";
const KEY = "test-helius-key-do-not-leak";

async function load() {
  const cache = await import("../app/lib/ttlCache");
  cache.clearTtlCache();
  return import("../app/api/passport/stamps/route");
}

const req = (qs: string) => new NextRequest(`http://localhost/api/passport/stamps?${qs}`);

describe("/api/passport/stamps", () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.HELIUS_API_KEY = KEY;
    process.env.SOLANA_RPC_URLS = "";
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it("returns the Seeker Summer stamp for moneysauce.skr", async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ result: { items: [badge] } }), { status: 200 }));
    globalThis.fetch = spy as unknown as typeof fetch;
    const { GET } = await load();
    const res = await GET(req("name=moneysauce.skr"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.owner).toBe(OWNER);
    expect(body.stamps).toHaveLength(1);
    expect(body.stamps[0].eventId).toBe("seeker-summer-2026");
    expect(JSON.stringify(body)).not.toContain(KEY);
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("helius-rpc.com");
    expect(JSON.parse(String(init.body)).method).toBe("getAssetsByOwner");
  });

  it("works with a wallet address too", async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ result: { items: [badge] } }), { status: 200 })) as unknown as typeof fetch;
    const { GET } = await load();
    const body = await (await GET(req(`wallet=${OWNER}`))).json();
    expect(body.stamps).toHaveLength(1);
  });

  it("drops a fake badge with the right name but another authority", async () => {
    const fake = JSON.parse(JSON.stringify(badge));
    fake.authorities = [{ address: "EZqDCP6LJgNXC9vPJKtWacPit7odmWGBusLsP2QKqF1n" }];
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ result: { items: [fake] } }), { status: 200 })) as unknown as typeof fetch;
    const { GET } = await load();
    const body = await (await GET(req("name=moneysauce.skr"))).json();
    expect(body.stamps).toEqual([]);
  });

  it("caches the lookup per wallet", async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ result: { items: [badge] } }), { status: 200 }));
    globalThis.fetch = spy as unknown as typeof fetch;
    const { GET } = await load();
    await GET(req("name=moneysauce.skr"));
    await GET(req(`wallet=${OWNER}`));
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("returns no stamps for an unclaimed name", async () => {
    const { GET } = await load();
    const body = await (await GET(req("name=nobody.skr"))).json();
    expect(body).toMatchObject({ owner: null, stamps: [] });
  });

  it("rejects a bad query", async () => {
    const { GET } = await load();
    expect((await GET(req(""))).status).toBe(400);
    expect((await GET(req("q=not%20valid!"))).status).toBe(400);
  });

  it("fails cleanly without leaking the key when Helius errors", async () => {
    globalThis.fetch = vi.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const { GET } = await load();
    const res = await GET(req("name=moneysauce.skr"));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(KEY);
  });
});
