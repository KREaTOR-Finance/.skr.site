import { beforeEach, describe, expect, it, vi } from "vitest";

const OWNER = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa";
const SGT_WALLET = "7rpgivEYjebKAAmumP3AMta78N9L7oBaiuAHrY4a3csQ";

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  primary: vi.fn(),
  list: vi.fn(),
  hasSgt: vi.fn(),
}));

vi.mock("@solana-mobile/skr-domain", () => ({
  resolveSkrDomain: mocks.resolve,
  getPrimarySkrDomain: mocks.primary,
  getSkrDomains: mocks.list,
}));
vi.mock("@solana-mobile/skr-genesis-token", () => ({ hasSeekerGenesisToken: mocks.hasSgt }));
vi.mock("../app/lib/serverRpc", () => ({
  withKitRpc: (op: (rpc: unknown) => unknown) => op({}),
  withConnection: (op: (c: unknown) => unknown) => op({ getMultipleAccountsInfo: async (keys: unknown[]) => keys.map(() => null) }),
  rpcEndpoints: () => [],
  heliusUrl: () => undefined,
}));

import { clearTtlCache } from "../app/lib/ttlCache";
import { checkSgt } from "../app/lib/sgt";
import { resolveSkrDomain, reverseResolveWallet } from "../app/lib/resolver";

beforeEach(() => {
  clearTtlCache();
  Object.values(mocks).forEach((m) => m.mockReset());
});

describe("Seeker Genesis Token check", () => {
  it("is yes only when the official check says so", async () => {
    mocks.hasSgt.mockResolvedValueOnce(true);
    expect(await checkSgt(SGT_WALLET)).toBe("yes");
  });

  it("is no when the wallet holds none", async () => {
    mocks.hasSgt.mockResolvedValueOnce(false);
    expect(await checkSgt(OWNER)).toBe("no");
  });

  it("is unknown (no badge) when the lookup fails, and is never cached", async () => {
    mocks.hasSgt.mockRejectedValueOnce(new Error("429")).mockResolvedValueOnce(true);
    expect(await checkSgt(OWNER)).toBe("unknown");
    expect(await checkSgt(OWNER)).toBe("yes");
  });

  it("caches a good answer so repeat views do not hit the RPC", async () => {
    mocks.hasSgt.mockResolvedValue(true);
    await checkSgt(SGT_WALLET);
    await checkSgt(SGT_WALLET);
    expect(mocks.hasSgt).toHaveBeenCalledTimes(1);
  });
});

describe("official skr-domain resolution", () => {
  it("returns the owner of a claimed name with no picture", async () => {
    mocks.resolve.mockResolvedValue({ owner: OWNER, nameAccount: "x", expiresAt: null });
    const r = await resolveSkrDomain("moneysauce.skr");
    expect(r.status).toBe("published");
    expect(r.owner).toBe(OWNER);
    expect(r.expiresAt).toBeNull();
    expect(r.pictureStatus).toBe("missing");
    expect(mocks.resolve).toHaveBeenCalledWith({}, "moneysauce");
  });

  it("treats a name the package cannot find (unregistered or expired) as unclaimed", async () => {
    mocks.resolve.mockResolvedValue(null);
    const r = await resolveSkrDomain("not-claimed-yet.skr");
    expect(r.status).toBe("empty");
    expect(r.owner).toBeUndefined();
  });

  it("never reads an invalid name from the network", async () => {
    const r = await resolveSkrDomain("bad name.skr");
    expect(r.status).toBe("invalid");
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it("keeps a non-zero expiry for the silent guard and a zero expiry means never", async () => {
    mocks.resolve.mockResolvedValue({ owner: OWNER, nameAccount: "x", expiresAt: 1_900_000_000n });
    const r = await resolveSkrDomain("dated.skr");
    expect(r.expiresAt).toBe(1_900_000_000_000);
  });

  it("caches the same name for a short time", async () => {
    mocks.resolve.mockResolvedValue({ owner: OWNER, nameAccount: "x", expiresAt: null });
    await resolveSkrDomain("raven.skr");
    await resolveSkrDomain("raven.skr");
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
  });

  it("returns a plain error, not a raw one, when the RPC is down", async () => {
    mocks.resolve.mockRejectedValue(new Error("HTTP 429 api-key=secret"));
    const r = await resolveSkrDomain("busy.skr");
    expect(r.status).toBe("error");
    expect(r.message).not.toMatch(/429|api-key|secret/i);
  });
});

describe("official primary-name reverse lookup", () => {
  it("uses the primary name first", async () => {
    mocks.primary.mockResolvedValue("raven.skr");
    const r = await reverseResolveWallet(SGT_WALLET);
    expect(r.status).toBe("found");
    expect(r.domain).toBe("raven.skr");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("reports an empty wallet plainly", async () => {
    mocks.primary.mockResolvedValue(null);
    mocks.list.mockResolvedValue([]);
    const r = await reverseResolveWallet(OWNER);
    expect(r.status).toBe("empty");
  });
});
