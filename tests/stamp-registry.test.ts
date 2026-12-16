import { describe, expect, it } from "vitest";
import badge from "./fixtures/stamp-seeker-summer-badge.json";
import {
  STAMP_REGISTRY,
  matchStampRule,
  mergeStampSources,
  stampsFromAssets,
  type DasAssetLike,
  type NftStampRule,
} from "../app/lib/stampRegistry";

// Real Helius DAS record of moneysauce.skr's Seeker Summer Badge, read 2026-12-15.
const REAL = badge as unknown as DasAssetLike;
const OWNER = "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa";
const OTHER = "EZqDCP6LJgNXC9vPJKtWacPit7odmWGBusLsP2QKqF1n";

const clone = (patch: (a: DasAssetLike) => void = () => {}): DasAssetLike => {
  const a = JSON.parse(JSON.stringify(REAL)) as DasAssetLike;
  patch(a);
  return a;
};

describe("stamp registry", () => {
  it("starts with Seeker Summer 2026 as the only verified event", () => {
    expect(STAMP_REGISTRY.map((r) => [r.id, r.status])).toEqual([["seeker-summer-2026", "verified"]]);
    expect(STAMP_REGISTRY[0].authority).toBe("7AM9m8SPUvHgfnkpLUWbnvetdKVn6NyRgu86stYidQEX");
  });

  it("gives moneysauce.skr the Seeker Summer stamp, linked to Solscan", () => {
    const stamps = stampsFromAssets([REAL], OWNER);
    expect(stamps).toHaveLength(1);
    expect(stamps[0]).toMatchObject({
      source: "verified",
      eventId: "seeker-summer-2026",
      title: "Seeker Summer 2026",
      solscan: "https://solscan.io/token/7Faj3J5CV3p7bE54hkgFNAyeLYTjaJ3Z3SJjWXJGT9AB",
    });
  });

  it("rejects a fake NFT with the right name but the wrong update authority", () => {
    const fake = clone((a) => {
      a.authorities = [{ address: OTHER }];
    });
    expect(matchStampRule(fake, OWNER)).toBeNull();
    expect(stampsFromAssets([fake], OWNER)).toEqual([]);
  });

  it("rejects a fake with the right name and no authority at all", () => {
    expect(matchStampRule(clone((a) => { a.authorities = []; }), OWNER)).toBeNull();
  });

  it("rejects the right authority when the metadata does not match", () => {
    expect(matchStampRule(clone((a) => { a.content!.metadata!.description = "Free SOL airdrop"; }), OWNER)).toBeNull();
    expect(matchStampRule(clone((a) => { a.content!.metadata!.symbol = "FAKE"; }), OWNER)).toBeNull();
    expect(matchStampRule(clone((a) => { a.content!.json_uri = "https://evil.example/x.json"; }), OWNER)).toBeNull();
    expect(matchStampRule(clone((a) => { a.content!.metadata!.attributes = [{ trait_type: "Event", value: "Other" }]; }), OWNER)).toBeNull();
    expect(matchStampRule(clone((a) => { a.compression = { compressed: false }; }), OWNER)).toBeNull();
  });

  it("rejects a burnt badge, and a badge no longer owned by this wallet", () => {
    expect(matchStampRule(clone((a) => { a.burnt = true; }), OWNER)).toBeNull();
    expect(matchStampRule(REAL, OTHER)).toBeNull();
  });

  it("never gives a stamp for a best-guess registry entry", () => {
    const guess: NftStampRule = { ...STAMP_REGISTRY[0], id: "guess", status: "best-guess" };
    expect(matchStampRule(REAL, OWNER, [guess])).toBeNull();
  });

  it("counts one stamp per event even with several badges", () => {
    const second = clone((a) => { a.id = "SecondBadge111111111111111111111111111111111"; });
    expect(stampsFromAssets([REAL, second], OWNER)).toHaveLength(1);
  });

  it("leaves room for community meetup stamps", () => {
    const verified = stampsFromAssets([REAL], OWNER);
    expect(mergeStampSources(verified)).toEqual(verified);
    const community = { ...verified[0], id: "meetup:1", source: "community" as const, host: "moneysauce.skr" };
    expect(mergeStampSources(verified, [community]).map((s) => s.source)).toEqual(["verified", "community"]);
  });
});
