// Web edit flow: browser-side checks, wallet list, the editor UI and the edit API routes.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Buffer } from "buffer";
import { NextRequest } from "next/server";
import { Keypair, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { computeBudgetIxs, createRecordIx, updateRecordIx } from "../app/lib/passportEdit/ans";
import { checkPrepared, diffChanges, fieldError, labelOf, sol, walletMessage, type PrepareResult } from "../app/lib/passportEdit/client";

const owner = Keypair.generate().publicKey;
const B64 = (ixs: TransactionInstruction[], payer = owner) =>
  Buffer.from(new VersionedTransaction(new TransactionMessage({ payerKey: payer, recentBlockhash: "11111111111111111111111111111111", instructions: ixs }).compileToV0Message()).serialize()).toString("base64");
const goodIxs = [...computeBudgetIxs(80_000), createRecordIx(owner, "moneysauce", "Twitter", 64), updateRecordIx(owner, "moneysauce", "Twitter", "skrsite", 64)];
const prepared = (over: Partial<PrepareResult> = {}): PrepareResult => ({
  domain: "moneysauce.skr",
  transaction: B64(goodIxs),
  writes: [{ record: "Twitter", label: "X (Twitter)", to: "skrsite", create: true }],
  rentLamports: 1_336_320,
  feeLamports: 6_600,
  totalLamports: 1_342_920,
  walletLamports: 29_065_571,
  computeUnits: 12_000,
  lastValidBlockHeight: 1,
  ...over,
});

describe("browser-side edit checks", () => {
  it("diffs only changed records and treats empty as clear", () => {
    expect(diffChanges({ Twitter: "a", Pic: "https://x.y/p.png" }, { Twitter: "a ", Pic: "", Github: "gh" })).toEqual([
      { record: "Pic", value: "" },
      { record: "Github", value: "gh" },
    ]);
  });
  it("flags bad changed values only", () => {
    expect(fieldError("Email", {}, { Email: "nope" })).toBeTruthy();
    expect(fieldError("Email", { Email: "nope" }, { Email: "nope" })).toBeNull();
    expect(fieldError("Twitter", {}, { Twitter: "skrsite" })).toBeNull();
  });
  it("normalizes names and formats SOL without inventing digits", () => {
    expect(labelOf("MoneySauce.skr")).toBe("moneysauce");
    expect(sol(1_342_920)).toBe("0.00134292");
    expect(sol(0)).toBe("0");
  });
  it("accepts a guarded transaction that matches the summary", () => {
    expect(checkPrepared(prepared(), owner.toBase58(), "moneysauce.skr")).toBeInstanceOf(VersionedTransaction);
  });
  it("refuses a summary that doesn't match the bytes", () => {
    expect(() => checkPrepared(prepared({ writes: [{ record: "Twitter", label: "X", to: "other", create: true }] }), owner.toBase58(), "moneysauce")).toThrow(/didn't match/);
  });
  it("refuses a SOL transfer hidden in the transaction", () => {
    const steal = SystemProgram.transfer({ fromPubkey: owner, toPubkey: Keypair.generate().publicKey, lamports: 1 });
    expect(() => checkPrepared(prepared({ transaction: B64([...goodIxs, steal]) }), owner.toBase58(), "moneysauce")).toThrow();
  });
  it("refuses another name, another owner, a bad total and garbage bytes", () => {
    expect(() => checkPrepared(prepared(), owner.toBase58(), "raven")).toThrow();
    expect(() => checkPrepared(prepared(), Keypair.generate().publicKey.toBase58(), "moneysauce")).toThrow();
    expect(() => checkPrepared(prepared({ totalLamports: 9 }), owner.toBase58(), "moneysauce")).toThrow(/add up/);
    expect(() => checkPrepared(prepared({ transaction: "AAAA" }), owner.toBase58(), "moneysauce")).toThrow(/couldn't be read/);
  });
  it("explains wallet errors in plain words", () => {
    expect(walletMessage(new Error("User rejected the request"))).toMatch(/cancelled/);
    expect(walletMessage(new Error("Blockhash not found"))).toMatch(/expired/);
  });
});

describe("wallet list (Wallet Standard + Mobile Wallet Adapter)", () => {
  it("keeps Solana wallets that can connect and sign, Seed Vault first", async () => {
    const { editWallets, walletLabel } = await import("../app/lib/editWallet");
    const f = (names: string[]) => Object.fromEntries(names.map((n) => [n, {}]));
    const w = (name: string, chains: string[], feats: string[]) => ({ name, chains, features: f(feats), accounts: [], icon: "data:," as const, version: "1.0.0" as const });
    const list = [
      w("Desktop Wallet", ["solana:mainnet"], ["standard:connect", "solana:signAndSendTransaction"]),
      w("EVM only", ["eip155:1"], ["standard:connect"]),
      w("No signing", ["solana:mainnet"], ["standard:connect"]),
      w("Mobile Wallet Adapter", ["solana:mainnet"], ["standard:connect", "solana:signTransaction"]),
    ];
    const out = editWallets(list as never);
    expect(out.map((x) => x.name)).toEqual(["Mobile Wallet Adapter", "Desktop Wallet"]);
    expect(walletLabel(out[0])).toMatch(/Seed Vault/);
  });
});

describe("editor UI", () => {
  it("starts read-only with an Edit button and no AllDomains directions", async () => {
    const { default: EditPassport } = await import("../app/components/passport/EditPassport");
    const html = renderToStaticMarkup(createElement(EditPassport, { domain: "moneysauce.skr" }));
    expect(html).toContain("Edit this Passport</button>");
    expect(html).toMatch(/Browsing stays read-only/);
    expect(html).toMatch(/never moves funds/);
    expect(html).not.toMatch(/alldomains\.id|on AllDomains/i);
    expect(html).not.toMatch(/Approve in wallet/);
  });
  it("asks for a name first on /passport", async () => {
    const { default: EditPassport } = await import("../app/components/passport/EditPassport");
    const html = renderToStaticMarkup(createElement(EditPassport, {}));
    expect(html).toMatch(/Look up a \.skr name above/);
    expect(html).not.toContain("<button");
  });
  it("shows every change and the exact deposit, fee and total", async () => {
    const { ReviewSummary } = await import("../app/components/passport/EditPassport");
    const html = renderToStaticMarkup(createElement(ReviewSummary, { p: prepared(), name: "moneysauce.skr" }));
    expect(html).toContain("X (Twitter) · new record");
    expect(html).toContain("to: skrsite");
    expect(html).toContain("0.00133632 SOL");
    expect(html).toContain("0.0000066 SOL");
    expect(html).toContain("0.00134292 SOL");
    expect(html).toMatch(/no SOL or tokens leave your wallet/);
  });
  it("guides people with no wallet and labels Seed Vault", async () => {
    const { WalletPicker } = await import("../app/components/passport/EditPassport");
    expect(renderToStaticMarkup(createElement(WalletPicker, { wallets: [], onPick: () => {} }))).toMatch(/choose Seed Vault/);
    expect(renderToStaticMarkup(createElement(WalletPicker, { wallets: [{ name: "Mobile Wallet Adapter", icon: "data:image/png;base64," as const }], onPick: () => {} }))).toMatch(/Seed Vault \(Mobile Wallet Adapter\)/);
  });
  it("picture tips point owners to the editor, not AllDomains", async () => {
    const { pictureTipText } = await import("../app/components/passport/EditPassport");
    for (const s of ["missing", "broken", "unsupported"] as const) expect(pictureTipText(s)).not.toMatch(/AllDomains/);
    expect(pictureTipText("broken")).toMatch(/edit your picture/);
  });
});

describe("no page sends people to AllDomains to make changes", () => {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?|js)$/.test(n) && !/seekerscan\/(programs|tokens)/.test(p)) files.push(p);
    }
  };
  walk(join(__dirname, "..", "app"));
  it("only claims and source credits mention AllDomains", () => {
    const bad: string[] = [];
    for (const f of files) {
      for (const line of readFileSync(f, "utf8").split("\n")) {
        if (/(Pic record on AllDomains|on AllDomains\b.*(record|change|edit|unwrap)|Make changes|Official AllDomains site|unwrap it on AllDomains|You make the change on AllDomains)/i.test(line)) bad.push(`${f}: ${line.trim().slice(0, 120)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

// Route tests: the server module is mocked, so nothing touches Solana.
const prepareMock = vi.fn();
const relayMock = vi.fn();
vi.mock("@/app/lib/passportEdit/server", async () => {
  const guard = await import("../app/lib/passportEdit/guard");
  class EditError extends Error {
    constructor(message: string, public status = 400) {
      super(message);
    }
  }
  return { EditError, GuardError: guard.GuardError, preparePassportEdit: (i: unknown) => prepareMock(i), relaySignedEdit: (i: unknown) => relayMock(i) };
});

describe("edit API routes", () => {
  let ip = 0;
  const req = (url: string, body?: string) =>
    new NextRequest(url, { method: body === undefined ? "GET" : "POST", body, headers: { "x-forwarded-for": `10.0.0.${++ip}` } });
  beforeEach(() => {
    prepareMock.mockReset();
    relayMock.mockReset();
  });
  it("prepare returns the dry-run summary and passes the input through", async () => {
    const { POST } = await import("../app/api/passport/edit/prepare/route");
    prepareMock.mockResolvedValue(prepared());
    const res = await POST(req("https://www.skr.site/api/passport/edit/prepare", JSON.stringify({ name: "moneysauce.skr", wallet: owner.toBase58(), changes: [{ record: "Twitter", value: "skrsite" }] })));
    expect(res.status).toBe(200);
    expect((await res.json()).totalLamports).toBe(1_342_920);
    expect(prepareMock).toHaveBeenCalledWith({ name: "moneysauce.skr", wallet: owner.toBase58(), changes: [{ record: "Twitter", value: "skrsite" }] });
  });
  it("prepare maps bad JSON, owner errors and guard refusals", async () => {
    const { POST } = await import("../app/api/passport/edit/prepare/route");
    const server = await import("@/app/lib/passportEdit/server");
    expect((await POST(req("https://www.skr.site/x", "{"))).status).toBe(400);
    prepareMock.mockRejectedValue(new server.EditError("This wallet doesn't own moneysauce.skr.", 403));
    const r1 = await POST(req("https://www.skr.site/x", "{}"));
    expect(r1.status).toBe(403);
    expect((await r1.json()).error).toMatch(/doesn't own/);
    prepareMock.mockRejectedValue(new server.GuardError("System transfer isn't allowed"));
    const r2 = await POST(req("https://www.skr.site/x", "{}"));
    expect(r2.status).toBe(409);
    expect((await r2.json()).error).toMatch(/^Refused/);
  });
  it("send relays only through the guarded server path", async () => {
    const { POST } = await import("../app/api/passport/edit/send/route");
    relayMock.mockResolvedValue("5sig");
    const res = await POST(req("https://www.skr.site/x", JSON.stringify({ name: "moneysauce.skr", wallet: "w", transaction: "AA" })));
    expect(await res.json()).toEqual({ signature: "5sig" });
    const server = await import("@/app/lib/passportEdit/server");
    relayMock.mockRejectedValue(new server.GuardError("extra signer"));
    expect((await POST(req("https://www.skr.site/x", "{}"))).status).toBe(409);
  });
  it("status refuses things that aren't signatures", async () => {
    const { GET } = await import("../app/api/passport/edit/status/route");
    expect((await GET(req("https://www.skr.site/api/passport/edit/status?sig=nope"))).status).toBe(400);
  });
});
