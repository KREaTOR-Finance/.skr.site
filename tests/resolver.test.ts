import { describe, expect, it } from "vitest";
import { extractSkrLabelFromHost, normalizeSkrLabel, SKR_LABEL_MAX } from "../app/lib/host";
import { PublicKey } from "@solana/web3.js";
import { classifyNameAccount, IPFS_GATEWAY, ARWEAVE_GATEWAY, isSolanaPubkey, isWrappedNameOwner, NAME_GRACE_MS, normalizeSkrDomain, publicHttpsImage, publicProfileUrl, skrNftRecordPda, wildcardKind } from "../app/lib/resolver";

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
  it("draws https, ipfs, and arweave pictures, and rejects http and data URIs", () => {
    expect(publicHttpsImage("https://example.com/me.png")).toEqual({ picture: "https://example.com/me.png", pictureStatus: "ok" });
    expect(publicHttpsImage("ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG")).toEqual({
      picture: `${IPFS_GATEWAY}QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG`,
      pictureStatus: "ok",
    });
    expect(publicHttpsImage("ipfs://ipfs/bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi")).toEqual({
      picture: `${IPFS_GATEWAY}bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi`,
      pictureStatus: "ok",
    });
    expect(publicHttpsImage("ar://d2m0jiosI_PRamKyrf81kjClSAhtaWjc3mCCzBrpjaE")).toEqual({
      picture: `${ARWEAVE_GATEWAY}d2m0jiosI_PRamKyrf81kjClSAhtaWjc3mCCzBrpjaE`,
      pictureStatus: "ok",
    });
    expect(publicHttpsImage("arwv://abcDEF123_-")).toEqual({
      picture: `${ARWEAVE_GATEWAY}abcDEF123_-`,
      pictureStatus: "ok",
    });
    expect(publicHttpsImage("http://example.com/me.png")).toEqual({ pictureStatus: "unsupported" });
    expect(publicHttpsImage("data:image/png;base64,aaa")).toEqual({ pictureStatus: "unsupported" });
    expect(publicHttpsImage("")).toEqual({ pictureStatus: "missing" });
  });
});

describe(".skr name length", () => {
  it("uses the DNS label max of 63 on both search and host", () => {
    expect(SKR_LABEL_MAX).toBe(63);
    const ok = "a".repeat(63);
    const tooLong = "a".repeat(64);
    expect(normalizeSkrLabel(ok)).toBe(ok);
    expect(normalizeSkrLabel(tooLong)).toBeNull();
    expect(normalizeSkrDomain(`${ok}.skr`)).toEqual({ label: ok, domain: `${ok}.skr` });
    expect(normalizeSkrDomain(`${tooLong}.skr`)).toBeNull();
    expect(extractSkrLabelFromHost(`${ok}.skr.site`)).toBe(ok);
    expect(extractSkrLabelFromHost(`${tooLong}.skr.site`)).toBeNull();
  });
});

describe("wrapped .skr names", () => {
  it("treats the AllDomains nft_record PDA as a wrapped owner, not a holder wallet", () => {
    // Recorded fixture: name account 111...111, PDA derived with seeds
    // ["nft_record", nameHouse(.skr), nameAccount] on Name House
    // NH3uX6FtVE2fNREAioP7hm5RaozotZxeL6khU1EHx51.
    const nameAccount = new PublicKey("11111111111111111111111111111111");
    const pda = skrNftRecordPda(nameAccount);
    expect(pda.toBase58()).toBe("DYjgSZGsBsQA81Zu7wPyjchekEuV46YKfKhCs1pU6C9S");
    expect(isWrappedNameOwner(pda.toBase58(), nameAccount)).toBe(true);
    expect(isWrappedNameOwner("FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa", nameAccount)).toBe(false);
  });
});
