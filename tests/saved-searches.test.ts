import { describe, expect, it } from "vitest";
import { MAX_SAVED, addSaved, clearCookieString, normalizeList, parseSavedCookie, savedCookieString, savedLabel, savedValue } from "../app/lib/savedSearches.js";

const W1 = "6ncgV5RBZa3zUojLqhvmvJsBUaZWJ8c2Pu34LTB7QzPj";
const W2 = "EZqDCP6LJgNXC9vPJKtWacPit7odmWGBusLsP2QKqF1n";
const SIG = "uGujZcby6SeccpSXnHfujHjUVZYeUUDdAdQ89se2KPR8N1NjdHFGXPd16sVqJy34VdYidrGMPzzwFfaXczUSUZ4";

describe("saved searches", () => {
  it("keeps wallets and .skr names, lowercases names, and skips empty, invalid and signatures", () => {
    expect(savedValue("  Alice.skr ")).toBe("alice.skr");
    expect(savedValue("bob")).toBe("bob.skr");
    expect(savedValue("carol.skr.site")).toBe("carol.skr");
    expect(savedValue(W1)).toBe(W1);
    expect(savedValue("")).toBeNull();
    expect(savedValue("   ")).toBeNull();
    expect(savedValue(SIG)).toBeNull();
    expect(savedValue("not a name!")).toBeNull();
  });

  it("puts the newest first and dedupes .skr names case-insensitively", () => {
    let l = addSaved([], "alice.skr");
    l = addSaved(l, W1);
    l = addSaved(l, "ALICE.skr");
    expect(l).toEqual(["alice.skr", W1]);
    l = addSaved(l, W1);
    expect(l).toEqual([W1, "alice.skr"]);
  });

  it("does not change the list for signatures or empty input", () => {
    expect(addSaved(["alice.skr"], SIG)).toEqual(["alice.skr"]);
    expect(addSaved(["alice.skr"], "")).toEqual(["alice.skr"]);
  });

  it("caps the list", () => {
    let l: string[] = [];
    for (let i = 0; i < MAX_SAVED + 4; i++) l = addSaved(l, "name" + i + ".skr");
    expect(l).toHaveLength(MAX_SAVED);
    expect(l[0]).toBe("name" + (MAX_SAVED + 3) + ".skr");
    expect(l).not.toContain("name0.skr");
  });

  it("round-trips through the cookie and ignores junk", () => {
    const c = savedCookieString(["alice.skr", W2], true);
    expect(c).toContain("Path=/; Max-Age=31536000; SameSite=Lax; Secure");
    expect(savedCookieString([], false)).not.toContain("Secure");
    expect(parseSavedCookie("a=1; " + c.split(";")[0] + "; b=2")).toEqual(["alice.skr", W2]);
    expect(parseSavedCookie("")).toEqual([]);
    expect(parseSavedCookie("skr_saved_addresses=%E0%A4%A")).toEqual([]);
    expect(parseSavedCookie("skr_saved_addresses=" + encodeURIComponent('{"x":1}'))).toEqual([]);
    expect(parseSavedCookie("skr_saved_addresses=" + encodeURIComponent(JSON.stringify(["<b>.skr", SIG, "Bob.skr", "bob.skr", 5])))).toEqual(["bob.skr"]);
    expect(normalizeList(null)).toEqual([]);
    expect(clearCookieString(true)).toContain("Max-Age=0");
  });

  it("shortens wallet chips but shows names in full", () => {
    expect(savedLabel("alice.skr")).toBe("alice.skr");
    expect(savedLabel(W1)).toBe("6ncg…QzPj");
  });
});
