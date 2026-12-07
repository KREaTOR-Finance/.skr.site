import { describe, expect, it } from "vitest";
import { extractSkrLabelFromHost, normalizeSkrLabel } from "../app/lib/host";
import { classifyNameAccount, isSolanaPubkey, NAME_GRACE_MS, normalizeSkrDomain, publicHttpsImage, publicProfileUrl, wildcardKind } from "../app/lib/resolver";

describe("wildcard host parsing", () => {
  it("extracts a .skr label from wildcard hostnames", () => {
    expect(extractSkrLabelFromHost("nakamura.skr.site")).toBe("nakamura");
    expect(extractSkrLabelFromHost("NAKAMURA.skr.site:3000")).toBe("nakamura");
  });

  it("leaves root hosts alone", () => {
    expect(extractSkrLabelFromHost("skr.site")).toBeNull();
    expect(extractSkrLabelFromHost("www.skr.site")).toBeNull();
    expect(extractSkrLabelFromHost("localhost:3000")).toBeNull();
  });
});

describe(".skr input normalization", () => {
  it("accepts labels and full .skr names", () => {
    expect(normalizeSkrLabel("thomas")).toBe("thomas");
    expect(normalizeSkrDomain("Thomas.skr")).toEqual({ label: "thomas", domain: "thomas.skr" });
  });

  it("rejects names that cannot be routed safely", () => {
    expect(normalizeSkrLabel("../nope")).toBeNull();
    expect(normalizeSkrDomain("bad name.skr")).toBeNull();
  });

  it("does not treat a Solana wallet as a .skr name", () => {
    const wallet = "7NQnWRziGPj3XWRwyEZzqqfYhvPZjCHBtJ3g96QQXbDH";
    expect(isSolanaPubkey(wallet)).toBe(true);
    expect(normalizeSkrDomain(wallet)).toBeNull();
  });

  it("builds the public wildcard URL", () => {
    expect(publicProfileUrl("thomas.skr")).toBe("https://thomas.skr.site");
  });

  it("treats a claimed name as a Passport, even if it once had a published URL record", () => {
    expect(wildcardKind({ status: "published", owner: "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa" })).toBe("passport");
    expect(wildcardKind({ status: "empty", owner: "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa" })).toBe("passport");
    expect(wildcardKind({ status: "empty" })).toBe("unclaimed");
    expect(wildcardKind({ status: "invalid" })).toBe("error");
    expect(wildcardKind({ status: "error" })).toBe("error");
  });

  it("treats an expired name as expired even if a stale owner were present", () => {
    expect(wildcardKind({ status: "expired", owner: "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa" })).toBe("expired");
  });
});

describe("name account lifecycle", () => {
  const owner = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa";
  const now = 1_700_000_000_000;

  it("treats a missing account as unclaimed", () => {
    expect(classifyNameAccount({ accountExists: false, now })).toEqual({ kind: "unclaimed" });
  });

  it("follows the current owner and never-expiring names stay live", () => {
    expect(classifyNameAccount({ accountExists: true, owner, expiresAtMs: 0, now })).toEqual({ kind: "passport", renewalWindow: false });
  });

  it("keeps the current owner during the AllDomains grace window", () => {
    expect(classifyNameAccount({ accountExists: true, owner, expiresAtMs: now - 1000, now })).toEqual({ kind: "passport", renewalWindow: true });
  });

  it("marks a name expired only after the grace window", () => {
    expect(classifyNameAccount({ accountExists: true, owner, expiresAtMs: now - NAME_GRACE_MS - 1, now })).toEqual({ kind: "expired" });
  });
});

describe("passport picture records", () => {
  it("only draws a public https image", () => {
    expect(publicHttpsImage("https://example.com/me.png")).toEqual({ picture: "https://example.com/me.png", pictureStatus: "ok" });
    expect(publicHttpsImage("ipfs://QmHash")).toEqual({ pictureStatus: "unsupported" });
    expect(publicHttpsImage("http://example.com/me.png")).toEqual({ pictureStatus: "unsupported" });
    expect(publicHttpsImage("")).toEqual({ pictureStatus: "missing" });
  });
});
