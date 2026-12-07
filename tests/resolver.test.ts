import { describe, expect, it } from "vitest";
import { extractSkrLabelFromHost, normalizeSkrLabel } from "../app/lib/host";
import { isSolanaPubkey, normalizeSkrDomain, publicProfileUrl, wildcardKind } from "../app/lib/resolver";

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
});
