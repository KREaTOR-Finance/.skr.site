// Rebuilds src/data/skr-burns.json from the chain: every burn the official Solana Mobile
// buy-and-burn wallet has made, plus the buys that fed them.
//   HELIUS_API_KEY=... node scripts/collect-burns.js        (key optional; public RPC is slower)
// The key is only read from the environment and is never written anywhere.
import fs from "node:fs";

const WALLET = "AFuZE1beQGWVBHMHUPJf2BSmhj7W5fotjGWeKpi8W3Sf";
const SKR = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const URL_ = process.env.HELIUS_API_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_API_KEY}` : "https://api.mainnet-beta.solana.com";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpc(method, params) {
  for (let k = 0; k < 10; k++) {
    const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (r.status === 429) { await sleep(1000 * (k + 1)); continue; }
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    return j.result;
  }
  throw new Error("rate limited");
}

const sigs = [];
for (let before; ; ) {
  const page = await rpc("getSignaturesForAddress", [WALLET, { limit: 1000, before, commitment: "finalized" }]);
  sigs.push(...page);
  if (page.length < 1000) break;
  before = page[page.length - 1].signature;
}
const burns = [];
const buys = [];
for (const s of sigs.reverse()) {
  if (s.err) continue;
  const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "finalized" }]);
  await sleep(250);
  if (!tx) continue;
  const burn = tx.transaction.message.instructions.find((i) => i.program === "spl-token" && /^burn(Checked)?$/.test(i.parsed?.type) && i.parsed.info.mint === SKR && i.parsed.info.authority === WALLET);
  if (burn) {
    const raw = burn.parsed.info.tokenAmount?.amount ?? burn.parsed.info.amount;
    burns.push({ sig: s.signature, time: s.blockTime, raw: String(raw), memo: /Solana Mobile burn/.test(s.memo || "") });
    continue;
  }
  const bal = (list) => new Map(list.map((b) => [`${b.owner}:${b.mint}`, BigInt(b.uiTokenAmount.amount)]));
  const pre = bal(tx.meta.preTokenBalances), post = bal(tx.meta.postTokenBalances);
  const got = (post.get(`${WALLET}:${SKR}`) ?? 0n) - (pre.get(`${WALLET}:${SKR}`) ?? 0n);
  if (got > 0n) {
    let spent = 0n, vault = null;
    for (const k of new Set([...pre.keys(), ...post.keys()])) {
      if (!k.endsWith(`:${USDC}`)) continue;
      const d = (pre.get(k) ?? 0n) - (post.get(k) ?? 0n);
      if (d > spent) { spent = d; vault = k.split(":")[0]; }
    }
    buys.push({ sig: s.signature, time: s.blockTime, skrRaw: String(got), usdcRaw: String(spent), vault });
  }
}
const supply = await rpc("getTokenSupply", [SKR, { commitment: "finalized" }]);
const sum = (a, f) => a.reduce((t, x) => t + BigInt(f(x)), 0n).toString();
const out = {
  asOf: Math.floor(Date.now() / 1000),
  wallet: WALLET,
  mint: SKR,
  mintSupplyRawAtSnapshot: supply.value.amount,
  burns: burns.map(({ sig, time, raw }) => ({ sig, time, raw })),
  burnsCount: burns.length,
  burnedRawTotal: sum(burns, (b) => b.raw),
  burnsMissingMemo: burns.filter((b) => !b.memo).length,
  buys: { count: buys.length, skrRawTotal: sum(buys, (b) => b.skrRaw), usdcRawTotal: sum(buys, (b) => b.usdcRaw), vaults: [...new Set(buys.map((b) => b.vault))], list: buys.map((b) => [b.sig, b.time, b.skrRaw, b.usdcRaw]) },
};
fs.writeFileSync(new URL("../src/data/skr-burns.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(`burns ${out.burnsCount}, burned ${Number(out.burnedRawTotal) / 1e6} SKR, buys ${buys.length}, USDC ${Number(out.buys.usdcRawTotal) / 1e6}, missing memo ${out.burnsMissingMemo}`);
