import { describe, expect, it } from "vitest";
import { earnedFor, earnedFromProfile, type CardFacts } from "../app/lib/passportEarned";

// moneysauce.skr — a known holder of all four starter awards (SGT, .skr name, SKR, staked SKR).
// Amounts follow the shape already shown on the card; rules care about presence, not the exact totals.
const MONEYSAUCE: CardFacts = {
  name: "moneysauce.skr",
  address: "FdTQs8n8TEZWys7ELs7ciKuo95zo5j373txeAWHwcFa",
  sgt: true,
  liquid: 2841.95,
  staked: 2_066_267.06,
  yieldEarned: 163_556.53,
  sol: "0.029",
};

// A known non-holder: the System Program address holds no SGT, owns no .skr name, and holds no SKR.
const NON_HOLDER: CardFacts = {
  name: "",
  address: "11111111111111111111111111111111",
  sgt: false,
  liquid: 0,
  staked: 0,
  yieldEarned: 0,
  sol: "0",
};

const ids = (d: CardFacts) => earnedFor(d).map((e) => e.id);

describe("earnedFor: moneysauce.skr (holder of all four)", () => {
  it("awards Seeker Genesis Token, .skr name, SKR holder and SKR staker", () => {
    expect(ids(MONEYSAUCE)).toEqual(["sgt", "name", "holder", "staker"]);
  });

  it("uses the agreed labels, stamp ink and 3D kinds", () => {
    const earned = earnedFor(MONEYSAUCE);
    expect(earned).toEqual([
      expect.objectContaining({ id: "sgt", label: "Seeker Genesis Token", kind: "cup", stamp: ["Seeker", "Genesis"], ink: "#00c9a7" }),
      expect.objectContaining({ id: "name", label: ".skr name", kind: "swap", stamp: [".SKR", "Name"], ink: "#9b7bff", desc: "This wallet owns moneysauce.skr (AllDomains, on Solana)." }),
      expect.objectContaining({ id: "holder", label: "SKR holder", kind: "coin", stamp: ["SKR", "Holder"], ink: "#ffb547" }),
      expect.objectContaining({ id: "staker", label: "SKR staker", kind: "gem", stamp: ["SKR", "Staker"], ink: "#ff6b6b" }),
    ]);
  });
});

describe("earnedFor: known non-holder", () => {
  it("awards nothing when the wallet has no SGT, no .skr name and no SKR", () => {
    expect(earnedFor(NON_HOLDER)).toEqual([]);
  });
});

describe("earnedFor: each rule, holder and non-holder", () => {
  const blank: CardFacts = { ...NON_HOLDER };

  it("SGT: only when the official check is yes", () => {
    expect(ids({ ...blank, sgt: true })).toEqual(["sgt"]);
    expect(ids({ ...blank, sgt: false })).toEqual([]);
  });

  it(".skr name: only when a name is present", () => {
    expect(ids({ ...blank, name: "moneysauce.skr" })).toEqual(["name"]);
    expect(ids({ ...blank, name: "" })).toEqual([]);
  });

  it("SKR holder: liquid or staked SKR, not yield alone", () => {
    expect(ids({ ...blank, liquid: 1 })).toEqual(["holder"]);
    expect(ids({ ...blank, staked: 1 })).toEqual(["holder", "staker"]);
    expect(ids({ ...blank, yieldEarned: 99 })).toEqual([]);
    expect(ids({ ...blank, liquid: 0, staked: 0 })).toEqual([]);
  });

  it("SKR staker: only when staked SKR is greater than zero", () => {
    expect(ids({ ...blank, staked: 0.0001 })).toEqual(["holder", "staker"]);
    expect(ids({ ...blank, liquid: 10, staked: 0 })).toEqual(["holder"]);
  });
});

describe("earnedFromProfile: maps official profile fields (view API)", () => {
  it("treats sgt 'yes' as earned and 'unknown' or 'no' as not earned", () => {
    expect(earnedFromProfile({ ...MONEYSAUCE, sgt: "yes" }).earned.map((e) => e.id)).toEqual(["sgt", "name", "holder", "staker"]);
    expect(earnedFromProfile({ ...MONEYSAUCE, sgt: "unknown" }).earned.map((e) => e.id)).toEqual(["name", "holder", "staker"]);
    expect(earnedFromProfile({ ...MONEYSAUCE, sgt: "no" }).earned.map((e) => e.id)).toEqual(["name", "holder", "staker"]);
  });

  it("returns no awards for a non-holder profile", () => {
    expect(earnedFromProfile(NON_HOLDER).earned).toEqual([]);
  });

  it("returns no awards when there is no name and no address", () => {
    expect(earnedFromProfile({}).earned).toEqual([]);
  });
});
