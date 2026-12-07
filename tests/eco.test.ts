import { describe, expect, it } from "vitest";
import fx from "./fixtures/eco-chain.json";
import {
  compactPositions,
  decodeGuardianTx,
  decodeStakeConfig,
  decodeStakingEvents,
  diffPositions,
  guardianAppName,
  parseUserStakeSlice,
  rankOf,
  summarizeVault,
  type Position,
} from "../app/lib/eco/decode";
import { GUARDIAN_KEYS, TREASURY_MIN_SKR } from "../app/lib/eco/constants";
import { guardianView } from "../app/lib/eco/view";

type Tx = Parameters<typeof decodeStakingEvents>[0];

describe("guardian votes (recorded mainnet fixtures)", () => {
  it("reads the app name a publisher registered", () => {
    expect(guardianAppName(Buffer.from(fx.app, "base64"))).toBe("InsigtX");
    expect(guardianAppName(Buffer.alloc(200))).toBeNull();
  });
  it("decodes a Solana Mobile reject vote", () => {
    const [v] = decodeGuardianTx(fx.vote as Tx);
    expect(v).toMatchObject({ kind: "vote", guardian: "VoTERefKuk8icVkXWwiHhXvW7C9QCUTB23BQR6CNpNm", approve: false, versionCode: 25, app: "Auw7GXbCWPSGwFXNZsXBRauamXtHwDHoRNshyMmJFRef" });
  });
  it("matches a vote to its release request by release hash", () => {
    const [p] = decodeGuardianTx(fx.propose as Tx);
    const [v] = decodeGuardianTx(fx.vote as Tx);
    expect(p.kind).toBe("propose");
    expect(p.versionCode).toBe(25);
    expect(p.release).toBe(v.release);
    expect(v.at - p.at).toBe(34);
  });
});


describe("guardian identities", () => {
  const sm = "VoTERefKuk8icVkXWwiHhXvW7C9QCUTB23BQR6CNpNm";
  const jito = "J1toG1dmGFGcfC1Ut7p9hYZb23j7J3etjXUiMHkSkyqs";
  const helius = "FVpommrn35fk8xRhAVkx2KdJtmWNEwNyJxm53xnLRoNx";
  it("names Solana Mobile from the official first-vote link, and marks Jito and Helius as best guesses", () => {
    expect(GUARDIAN_KEYS[sm]).toMatchObject({ name: "Solana Mobile", confidence: "official" });
    expect(GUARDIAN_KEYS[sm].sources.some((s) => s.url.includes("solanamobile.com/blog/introducing-the-first-solana-mobile-guardians"))).toBe(true);
    expect(GUARDIAN_KEYS[sm].sources.some((s) => s.url.includes("2hhMPgF8rBTKBTDevFqHPqB7woDgaRoisUhWF8iszFdJfSVLyBvLpDZbfUUeJUbtzE977CrZAn6Mt7tatxxUJpeL"))).toBe(true);
    expect(GUARDIAN_KEYS[jito]).toMatchObject({ name: "Jito", confidence: "guess" });
    expect(GUARDIAN_KEYS[helius]).toMatchObject({ name: "Helius", confidence: "guess" });
    expect(GUARDIAN_KEYS[jito].how.startsWith("Best guess")).toBe(true);
    expect(GUARDIAN_KEYS[helius].how.startsWith("Best guess")).toBe(true);
  });
});

describe("SKR staking (recorded mainnet fixtures)", () => {
  const config = decodeStakeConfig(Buffer.from(fx.config, "base64"));
  it("reads the stake config: 48h cooldown and a share price above 1", () => {
    expect(config.cooldownSeconds).toBe(172_800);
    expect(Number(config.sharePriceRaw) / 1e9).toBeGreaterThan(1);
  });
  it("reads exact unstake amounts from the program's own event", () => {
    const [e] = decodeStakingEvents(fx.unstake as Tx);
    expect(e.kind).toBe("unstake");
    expect(e.wallet).toBe("EqkQfx6yExkEMPcNY5MGZMmzuUkG3QijqYwmWrmPK7PX");
    expect(e.amount).toBeCloseTo(626_657.239, 2);
    expect(e.exact).toBe(true);
  });
  it("reads a stake event", () => {
    const events = decodeStakingEvents(fx.stake as Tx);
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].kind).toBe("stake");
    expect(events[0].amount).toBeGreaterThan(0);
  });
  it("parses the matching UserStake account and its pending exit", () => {
    const [a] = fx.unstakePosition as unknown as { pubkey: string; account: { data: [string, string] } }[];
    const p = parseUserStakeSlice(a.pubkey, a.account.data[0])!;
    expect(p.wallet).toBe("EqkQfx6yExkEMPcNY5MGZMmzuUkG3QijqYwmWrmPK7PX");
    expect(p.pendingRaw).toBeGreaterThan(0n);
    expect(p.unstakeTs).toBe((fx.unstake as { blockTime: number }).blockTime);
  });
});

const P = (key: string, wallet: string, skr: number, pending = 0, ts = 0): Position => ({
  key: key.padEnd(44, "1"),
  wallet,
  pool: "pool",
  sharesRaw: BigInt(Math.round(skr * 1e6)),
  pendingRaw: BigInt(Math.round(pending * 1e6)),
  unstakeTs: ts,
});
const cfg = { minimumStakeRaw: 0n, cooldownSeconds: 172_800, totalSharesRaw: 0n, sharePriceRaw: 1_000_000_000n };

describe("staked summary, treasury rule and rank", () => {
  const now = 1_800_000_000;
  const positions = [
    P("A", "treasury1", TREASURY_MIN_SKR),
    P("B", "alice", 20_000),
    P("C", "bob", 5_000, 50_000, now - 3600),
    P("D", "carol", 100, 30_000, now - 3 * 86_400),
  ];
  const s = summarizeVault({ config: { ...cfg, totalSharesRaw: BigInt(TREASURY_MIN_SKR + 25_100) * 1_000_000n }, positions, vaultRaw: 0n, supplyRaw: null, now });
  it("sets treasury-size wallets aside from the people's list", () => {
    expect(s.treasury.count).toBe(1);
    expect(s.leaderboard.map((r) => r.wallet)).toEqual(["alice", "bob", "carol"]);
  });
  it("splits the exit queue into cooling and withdrawable", () => {
    expect(s.cooling).toBe(50_000);
    expect(s.withdrawable).toBe(30_000);
    expect(s.horizon.next48h).toBe(50_000);
    expect(s.exits24h).toEqual({ count: 1, amount: 50_000 });
    expect(s.exits.map((e) => e.wallet)).toEqual(["bob"]);
  });
  it("ranks a stake among people", () => {
    expect(rankOf(s.peopleStakes, 20_000)).toBe(1);
    expect(rankOf(s.peopleStakes, 6_000)).toBe(2);
    expect(rankOf(s.peopleStakes, 0)).toBeNull();
  });
});

describe("activity from two scans", () => {
  const price = 1_000_000_000n;
  it("finds stakes, exits and withdrawals of 10,000 SKR or more, and ignores small ones", () => {
    const before = [P("A", "a", 20_000), P("B", "b", 50_000), P("C", "c", 10_000, 40_000, 100), P("D", "d", 15_000)];
    const after = [P("A", "a", 45_000), P("B", "b", 20_000, 30_000, 200), P("C", "c", 10_000, 0, 100), P("D", "d", 15_500)];
    const moves = diffPositions(compactPositions(before, price), after, price);
    const by = Object.fromEntries(moves.map((m) => [m.wallet, m]));
    expect(by.a).toMatchObject({ kind: "stake", amount: 25_000, exact: false });
    expect(by.b).toMatchObject({ kind: "unstake", amount: 30_000, exact: true });
    expect(by.c).toMatchObject({ kind: "withdraw", amount: 40_000, exact: true });
    expect(by.d).toBeUndefined();
  });
  it("tells a cancelled exit from a withdrawal", () => {
    const before = [P("C", "c", 10_000, 40_000, 100)];
    const after = [P("C", "c", 50_000, 0, 100)];
    const [m] = diffPositions(compactPositions(before, price), after, price);
    expect(m.kind).toBe("cancel");
  });
  it("does not count reward growth as a stake (shares, not value, are compared)", () => {
    const before = [P("T", "t", 1_000_000_000)];
    const moves = diffPositions(compactPositions(before, price), before, 1_001_000_000n);
    expect(moves).toEqual([]);
  });
});

describe("guardian view", () => {
  it("groups votes under their release and times them from the request", () => {
    const events = [...decodeGuardianTx(fx.vote as Tx), ...decodeGuardianTx(fx.propose as Tx)];
    const app = events[0].app;
    const now = events[0].at + 60;
    const g = guardianView({ events, newestSig: null, since: now - 3600, apps: { [app]: "InsigtX" } }, now);
    expect(g.releases).toHaveLength(1);
    expect(g.releases[0]).toMatchObject({ name: "InsigtX", versionCode: 25, approvals: 0, rejections: 1 });
    expect(g.releases[0].votes[0]).toMatchObject({ who: "Solana Mobile", confidence: "official", seconds: 34 });
    const sm = g.guardians.find((x) => x.name === "Solana Mobile")!;
    expect(sm).toMatchObject({ votes24h: 1, rejections24h: 1, medianSeconds24h: 34 });
    expect(g.today).toEqual({ votes: 1, releases: 1, apps: 1 });
  });
  it("drops releases older than a day", () => {
    const events = decodeGuardianTx(fx.vote as Tx);
    expect(guardianView({ events, newestSig: null, since: 0, apps: {} }, events[0].at + 90_000).releases).toEqual([]);
  });
});
