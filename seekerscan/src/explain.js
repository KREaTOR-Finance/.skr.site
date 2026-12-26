// The plain-language parser. Input: one transaction in Helius enhanced-transaction shape
// (or the same shape built by rpcAdapter.js). Output: a card model made of template keys and
// structured facts, so wording can be translated later without touching this logic.
//
// Rule of the road: we only state what a verified source supports (Helius labels, the chain's own
// balance changes and program logs, programs in our verified registry, the bundled verified token
// list). When a claim leans on anything else, the card carries a bestGuess explanation.

import { PROGRAMS, SKR_STAKING, STAKE_IX, BUBBLEGUM, HELIUS_SOURCE_NAMES, programInfo, isInfra } from "./programs.js";
import { tokenInfo, SOL_MINT, SKR_MINT } from "./tokens.js";
import { base58Decode, toHex } from "./base58.js";
import { decimalToRaw } from "./format.js";
import { BURN_WALLET, officialBurnRaw, burnAmountFact } from "./burn.js";
import { memoOnly, findLinks, hasBait, signersOf, attachedWallets } from "./memo.js";

const SOL_DUST = 3_000_000n; // 0.003 SOL: rent deposits, tips, fees. Ignored as a trade leg when tokens moved.
const TOKEN_ACCOUNT_RENT = 2_039_280n;
const SOLANA_MOBILE_GUARDIAN_POOL = "DPJ58trLsF9yPrBa2pk6UaRkvqW8hWUYjawe788WBuqr";

// ---------- small fact builders ----------
const amountFact = (raw, mint, decimals) => {
  const info = tokenInfo(mint);
  return { t: "amount", raw: raw.toString(), decimals: info.decimals ?? decimals ?? 0, mint: info.mint, symbol: info.symbol, verified: info.verified, fromMetadata: !!info.fromMetadata };
};
const solFact = (lamports) => amountFact(BigInt(lamports), SOL_MINT);
const addrFact = (address) => ({ t: "addr", address });
const programFact = (id) => ({ t: "program", id, name: programInfo(id)?.name || null });
const venueFact = (name) => ({ t: "text", value: name });
const nftFact = (mint) => ({ t: "nft", mint });

// ---------- reading the transaction ----------
function allInstructions(tx) {
  const out = [];
  for (const ix of tx.instructions || []) {
    out.push({ ...ix, _top: true });
    for (const inner of ix.innerInstructions || []) out.push({ ...inner, _top: false });
  }
  return out;
}

function ixBytes(ix) {
  try {
    return base58Decode(ix.data || "");
  } catch {
    return new Uint8Array();
  }
}

function readU64(bytes, off) {
  let v = 0n;
  for (let i = 7; i >= 0; i--) v = (v << 8n) | BigInt(bytes[off + i] ?? 0);
  return v;
}
function readU128(bytes, off) {
  return readU64(bytes, off) | (readU64(bytes, off + 8) << 64n);
}

function hasAccountData(tx) {
  return Array.isArray(tx.accountData) && tx.accountData.length > 0;
}

function transferRaw(tt) {
  if (tt._raw !== undefined) return BigInt(tt._raw);
  if (tt.rawTokenAmount?.tokenAmount !== undefined) return BigInt(tt.rawTokenAmount.tokenAmount);
  const dec = tt._decimals ?? tt.rawTokenAmount?.decimals ?? tokenInfo(tt.mint).decimals ?? guessDecimals(tt.tokenAmount);
  return decimalToRaw(tt.tokenAmount, dec);
}
function transferDecimals(tt) {
  return tt._decimals ?? tt.rawTokenAmount?.decimals ?? tokenInfo(tt.mint).decimals ?? guessDecimals(tt.tokenAmount);
}
function guessDecimals(n) {
  const s = String(n);
  return s.includes(".") ? s.split(".")[1].length : 0;
}

// Net balance change for one wallet. SOL excludes the network fee; wrapped SOL is folded into SOL.
export function walletDeltas(tx, wallet) {
  let sol = 0n;
  const tokens = new Map(); // mint -> { raw, decimals }
  const addToken = (mint, raw, decimals) => {
    const cur = tokens.get(mint) || { raw: 0n, decimals };
    cur.raw += raw;
    if (cur.decimals == null) cur.decimals = decimals;
    tokens.set(mint, cur);
  };
  if (hasAccountData(tx)) {
    for (const a of tx.accountData) {
      if (a.account === wallet) sol += BigInt(a.nativeBalanceChange || 0);
      for (const c of a.tokenBalanceChanges || []) {
        if (c.userAccount === wallet) addToken(c.mint, BigInt(c.rawTokenAmount.tokenAmount), c.rawTokenAmount.decimals);
      }
    }
    if (tx.feePayer === wallet) sol += BigInt(tx.fee || 0);
  } else {
    for (const nt of tx.nativeTransfers || []) {
      if (nt.toUserAccount === wallet) sol += BigInt(nt.amount);
      if (nt.fromUserAccount === wallet) sol -= BigInt(nt.amount);
    }
    for (const tt of tx.tokenTransfers || []) {
      const raw = transferRaw(tt);
      if (tt.toUserAccount === wallet) addToken(tt.mint, raw, transferDecimals(tt));
      if (tt.fromUserAccount === wallet) addToken(tt.mint, -raw, transferDecimals(tt));
    }
  }
  const wsol = tokens.get(SOL_MINT);
  if (wsol) {
    sol += wsol.raw;
    tokens.delete(SOL_MINT);
  }
  for (const [m, v] of tokens) if (v.raw === 0n) tokens.delete(m);
  return { sol, tokens };
}

function isNftLeg(mint, v, tx) {
  if (tokenInfo(mint).verified) return false;
  const std = (tx.tokenTransfers || []).find((t) => t.mint === mint)?.tokenStandard;
  if (std && /NonFungible|ProgrammableNonFungible/.test(std) && std !== "NonFungible?") return true;
  return v.decimals === 0 && (v.raw === 1n || v.raw === -1n);
}

function counterpartiesFrom(tx, wallet, direction, mint) {
  // direction "out": who received from wallet; "in": who sent to wallet
  const set = new Set();
  const tokenAccounts = new Set();
  for (const tt of tx.tokenTransfers || []) {
    if (tt.toTokenAccount) tokenAccounts.add(tt.toTokenAccount);
    if (tt.fromTokenAccount) tokenAccounts.add(tt.fromTokenAccount);
  }
  for (const a of tx.accountData || []) for (const c of a.tokenBalanceChanges || []) tokenAccounts.add(c.tokenAccount);
  if (!mint || mint === SOL_MINT) {
    for (const nt of tx.nativeTransfers || []) {
      if (direction === "out" && nt.fromUserAccount === wallet && nt.toUserAccount !== wallet && !tokenAccounts.has(nt.toUserAccount)) set.add(nt.toUserAccount);
      if (direction === "in" && nt.toUserAccount === wallet && nt.fromUserAccount !== wallet) set.add(nt.fromUserAccount);
    }
  }
  if (mint !== SOL_MINT) {
    for (const tt of tx.tokenTransfers || []) {
      if (mint && tt.mint !== mint) continue;
      if (direction === "out" && tt.fromUserAccount === wallet && tt.toUserAccount && tt.toUserAccount !== wallet) set.add(tt.toUserAccount);
      if (direction === "in" && tt.toUserAccount === wallet && tt.fromUserAccount && tt.fromUserAccount !== wallet) set.add(tt.fromUserAccount);
    }
  }
  set.delete("");
  return [...set];
}

function programsUsed(tx) {
  const ids = [];
  for (const ix of allInstructions(tx)) if (ix.programId && !ids.includes(ix.programId)) ids.push(ix.programId);
  return ids;
}

// "UpdatePool" -> "update pool". Program-written names, shown only as the program's own words.
function humanizeName(n) {
  return n.replace(/V\d+$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

function logNames(tx, programId) {
  return (tx._logInstructions || []).filter((l) => l.programId === programId).map((l) => l.name);
}

function legsOf(tx, wallet) {
  const d = walletDeltas(tx, wallet);
  const legs = [];
  for (const [mint, v] of d.tokens) legs.push({ mint, raw: v.raw, decimals: v.decimals, nft: isNftLeg(mint, v, tx) });
  const anyToken = legs.length > 0;
  if (d.sol !== 0n && (!anyToken || d.sol > SOL_DUST || d.sol < -SOL_DUST)) legs.push({ mint: SOL_MINT, raw: d.sol, decimals: 9, nft: false });
  return { legs, sol: d.sol };
}

const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

// Exact deposits the wallet paid to open token accounts in this transaction (from the chain's own createAccount calls).
function rentPaid(tx, wallet) {
  const own = (tx.nativeTransfers || []).filter((nt) => nt._create && nt._survives && nt.fromUserAccount === wallet && TOKEN_PROGRAMS.has(nt._owner));
  if ((tx.nativeTransfers || []).some((nt) => nt._create)) return own.length ? { n: own.length, lamports: own.reduce((a, nt) => a + BigInt(nt.amount), 0n) } : { n: 0, lamports: 0n };
  if (own.length) return { n: own.length, lamports: own.reduce((a, nt) => a + BigInt(nt.amount), 0n) };
  const n = (tx.nativeTransfers || []).filter((nt) => nt.fromUserAccount === wallet && BigInt(nt.amount) === TOKEN_ACCOUNT_RENT).length;
  return { n, lamports: TOKEN_ACCOUNT_RENT * BigInt(n) };
}

function rentSteps(tx, wallet) {
  const r = rentPaid(tx, wallet);
  return r.n > 0 ? [{ key: "step.rent", facts: { amount: solFact(r.lamports), count: r.n } }] : [];
}

function feeStep(tx, viewer) {
  if (tx.feePayer !== viewer) return [];
  return [{ key: "step.fee", facts: { amount: solFact(tx.fee || 0) } }];
}

function legSteps(legs) {
  return legs.map((l) => ({
    key: l.raw < 0n ? (l.nft ? "step.nft_out" : "step.out") : l.nft ? "step.nft_in" : "step.in",
    facts: l.nft ? { nft: nftFact(l.mint) } : { amount: amountFact(l.raw < 0n ? -l.raw : l.raw, l.mint, l.decimals) },
  }));
}

function tokenBestGuess(...facts) {
  const f = facts.find((x) => x && x.t === "amount" && x.fromMetadata);
  return f ? { key: "bg.unverified_token", facts: { token: f }, part: "token" } : null;
}

function base(tx, viewer) {
  return {
    signature: tx.signature,
    timestamp: tx.timestamp || null,
    feeLamports: tx.fee || 0,
    feePayer: tx.feePayer,
    viewer,
    status: tx.transactionError ? "failed" : "success",
    kind: "unknown",
    sentence: null,
    steps: [],
    bestGuess: null,
    evidence: [],
    you: true,
  };
}

// ---------- the explainers, in priority order ----------

function explainFailed(tx, card, viewer) {
  card.kind = "failed";
  card.you = tx.feePayer === viewer;
  card.sentence = { key: "failed", facts: { fee: solFact(tx.fee || 0) } };
  const attempted = programsUsed(tx).filter((id) => !isInfra(id));
  const known = attempted.find((id) => programInfo(id));
  const label = HELIUS_SOURCE_NAMES[tx.source];
  if (label) card.steps.push({ key: "step.tried", facts: { program: venueFact(label) } });
  else if (known) card.steps.push({ key: "step.tried", facts: { program: programFact(known) } });
  else if (attempted[0]) card.steps.push({ key: "step.tried_unverified", facts: { program: programFact(attempted[0]) } });
  card.steps.push(...feeStep(tx, viewer));
  card.evidence.push("transactionError present on chain");
  return card;
}

function explainSkrStaking(tx, card, viewer) {
  const ixs = allInstructions(tx).filter((ix) => ix.programId === SKR_STAKING.program);
  const userIx = ixs.find((ix) => SKR_STAKING.ix[toHex(ixBytes(ix).slice(0, 8))]);
  if (!userIx) return null;
  const bytes = ixBytes(userIx);
  const action = SKR_STAKING.ix[toHex(bytes.slice(0, 8))];
  const accounts = userIx.accounts || [];
  const userIndex = { stake: 4, unstake: 3, withdraw: 2, cancel_unstake: 3 }[action];
  const user = accounts[userIndex] || viewer;
  const pool = accounts[2];
  card.you = user === viewer;
  card.subject = user;
  card.evidence.push(`SKR staking program instruction "${action}" (decoded with the program's on-chain IDL)`);

  // Events emitted by the program (emit_cpi): Unstaked carries shares and share price.
  let event = null;
  for (const ix of ixs) {
    const b = ixBytes(ix);
    if (toHex(b.slice(0, 8)) !== SKR_STAKING.eventIxTag) continue;
    const disc = toHex(b.slice(8, 16));
    const body = b.slice(16);
    if (disc === "1bb39cd72f47c307") event = { name: "Unstaked", shares: readU128(body, 160), price: readU128(body, 176) };
    if (disc === "1459dfc6c27cdb0d") event = { name: "Withdrawn", amount: readU64(body, 96) };
    if (disc === "0b922dcde63ad5f0") event = { name: "Staked", amount: readU64(body, 160) };
  }

  const skrDelta = walletDeltas(tx, user).tokens.get(SKR_MINT)?.raw ?? 0n;
  if (action === "stake") {
    const amount = event?.amount ?? readU64(bytes, 8) ?? -skrDelta;
    card.kind = "stake";
    card.sentence = { key: "skr.stake", facts: { who: addrFact(user), amount: amountFact(amount, SKR_MINT) } };
    card.steps.push({ key: "step.skr_vault_in", facts: { amount: amountFact(amount, SKR_MINT) } });
    if (pool) card.steps.push({ key: pool === SOLANA_MOBILE_GUARDIAN_POOL ? "step.guardian_sm" : "step.guardian", facts: { pool: addrFact(pool) } });
  } else if (action === "unstake") {
    card.kind = "unstake";
    if (event?.name === "Unstaked") {
      const amount = (event.shares * event.price) / 1_000_000_000n;
      card.sentence = { key: "skr.unstake", facts: { who: addrFact(user), amount: amountFact(amount, SKR_MINT) } };
      card.steps.push({ key: "step.skr_shares", facts: { amount: amountFact(amount, SKR_MINT) } });
    } else {
      card.sentence = { key: "skr.unstake_noamount", facts: { who: addrFact(user) } };
    }
    card.steps.push({ key: "step.skr_cooldown", facts: {} });
  } else if (action === "withdraw") {
    const amount = event?.amount ?? (skrDelta > 0n ? skrDelta : 0n);
    card.kind = "unstake";
    card.sentence = { key: "skr.withdraw", facts: { who: addrFact(user), amount: amountFact(amount, SKR_MINT) } };
    card.steps.push({ key: "step.skr_vault_out", facts: { amount: amountFact(amount, SKR_MINT) } });
  } else if (action === "cancel_unstake") {
    card.kind = "stake";
    card.sentence = { key: "skr.cancel", facts: { who: addrFact(user) } };
  }
  card.steps.push({ key: "step.program", facts: { program: programFact(SKR_STAKING.program) } });
  card.steps.push(...feeStep(tx, viewer));
  return card;
}

function stakeOps(tx) {
  const ops = [];
  for (const ix of allInstructions(tx)) {
    if (ix.programId !== "Stake11111111111111111111111111111111111111") continue;
    let type = ix._parsed?.type;
    let info = ix._parsed?.info || {};
    if (!type) {
      const b = ixBytes(ix);
      if (b.length >= 4) type = STAKE_IX[b[0] | (b[1] << 8)];
      const acc = ix.accounts || [];
      if (type === "delegate") info = { stakeAccount: acc[0], voteAccount: acc[1] };
      if (type === "deactivate") info = { stakeAccount: acc[0] };
      if (type === "withdraw") info = { stakeAccount: acc[0], destination: acc[1], lamports: b.length >= 12 ? Number(readU64(b, 4)) : undefined };
      if (type === "split") info = { stakeAccount: acc[0], newSplitAccount: acc[1], lamports: b.length >= 12 ? Number(readU64(b, 4)) : undefined };
    }
    if (type) ops.push({ type, info, top: ix._top });
  }
  return ops;
}

function explainNativeStake(tx, card, viewer, ops) {
  const types = new Set(ops.map((o) => o.type));
  card.evidence.push(`Stake program instructions: ${[...types].join(", ")}`);
  const { sol } = walletDeltas(tx, viewer);
  if (types.has("withdraw")) {
    const op = ops.find((o) => o.type === "withdraw");
    const lamports = sol > 0n ? sol : BigInt(op.info.lamports || 0);
    card.kind = "unstake";
    card.sentence = { key: "sol.withdraw", facts: { amount: solFact(lamports) } };
    if (op.info.stakeAccount) card.steps.push({ key: "step.stake_account", facts: { account: addrFact(op.info.stakeAccount) } });
  } else if (types.has("deactivate")) {
    const accounts = [...new Set(ops.filter((o) => o.type === "deactivate").map((o) => o.info.stakeAccount))];
    card.kind = "unstake";
    card.sentence = { key: accounts.length > 1 ? "sol.deactivate_many" : "sol.deactivate", facts: { count: accounts.length } };
    if (types.has("split")) card.steps.push({ key: "step.split_first", facts: {} });
    card.steps.push({ key: "step.epoch_cooldown", facts: {} });
  } else if (types.has("delegate")) {
    const op = ops.find((o) => o.type === "delegate");
    const staked = sol < 0n ? -sol : 0n;
    card.kind = "stake";
    card.sentence = staked > 0n
      ? { key: "sol.stake", facts: { amount: solFact(staked), validator: addrFact(op.info.voteAccount) } }
      : { key: "sol.delegate", facts: { validator: addrFact(op.info.voteAccount) } };
    if (op.info.stakeAccount) card.steps.push({ key: "step.stake_account", facts: { account: addrFact(op.info.stakeAccount) } });
  } else if (types.has("merge")) {
    card.kind = "stake";
    card.sentence = { key: "sol.merge", facts: {} };
  } else if (types.has("split")) {
    card.kind = "stake";
    card.sentence = { key: "sol.split", facts: {} };
  } else if ([...types].some((t) => t.startsWith("authorize"))) {
    card.kind = "stake";
    card.sentence = { key: "sol.authorize", facts: {} };
  } else if (types.has("initialize") || types.has("initializeChecked")) {
    card.kind = "stake";
    card.sentence = { key: "sol.create", facts: { amount: solFact(sol < 0n ? -sol : 0n) } };
  } else {
    return null;
  }
  card.steps.push({ key: "step.program", facts: { program: programFact("Stake11111111111111111111111111111111111111") } });
  card.steps.push(...feeStep(tx, viewer));
  return card;
}

function explainStakePool(tx, card, viewer, poolId, legs) {
  const venue = venueFact(programInfo(poolId).short || programInfo(poolId).name);
  const out = legs.filter((l) => l.raw < 0n && !l.nft);
  const inn = legs.filter((l) => l.raw > 0n && !l.nft);
  const solOut = out.find((l) => l.mint === SOL_MINT);
  const solIn = inn.find((l) => l.mint === SOL_MINT);
  card.evidence.push(`Stake pool program ${programInfo(poolId).name}`);
  if (solOut && inn.length) {
    card.kind = "stake";
    const got = amountFact(inn[0].raw, inn[0].mint, inn[0].decimals);
    card.sentence = { key: "lst.stake", facts: { sent: amountFact(-solOut.raw, SOL_MINT), got, venue } };
    card.bestGuess = tokenBestGuess(got);
  } else if (solIn && out.length) {
    card.kind = "unstake";
    const sent = amountFact(-out[0].raw, out[0].mint, out[0].decimals);
    card.sentence = { key: "lst.unstake", facts: { sent, got: amountFact(solIn.raw, SOL_MINT), venue } };
    card.bestGuess = tokenBestGuess(sent);
    // Some of the same tokens came back in this transaction, so the amounts above are only the net result.
    const cameBack = (tx.tokenTransfers || []).some((t) => t.toUserAccount === viewer && t.mint === out[0].mint);
    if (cameBack) card.bestGuess = { key: "bg.lst_net", facts: {}, part: "amounts" };
  } else if (out.length && !inn.length) {
    card.kind = "unstake";
    const sent = amountFact(-out[0].raw, out[0].mint, out[0].decimals);
    card.sentence = { key: "lst.unstake_to_stake", facts: { sent, venue } };
  } else if (solIn && !out.length) {
    card.kind = "unstake";
    card.sentence = { key: "lst.withdraw_sol", facts: { got: amountFact(solIn.raw, SOL_MINT), venue } };
  } else {
    return null;
  }
  card.steps.push(...legSteps(legs));
  card.steps.push({ key: "step.program", facts: { program: programFact(poolId) } });
  card.steps.push(...feeStep(tx, viewer));
  return card;
}

const NFT_TYPES = /^(NFT_|COMPRESSED_NFT_|CANDY_MACHINE)/;
// Helius sometimes calls a plain SOL payment an "NFT bid" when the source is a minor app (seen on Collector Crypt).
// Its NFT labels are only used when the source is a marketplace/program on our verified list.
const heliusNftTrusted = (tx) => !!HELIUS_SOURCE_NAMES[tx.source];

function nftMarket(tx) {
  const label = HELIUS_SOURCE_NAMES[tx.source];
  if (label && heliusNftTrusted(tx) && NFT_TYPES.test(tx.type || "")) return label;
  const id = programsUsed(tx).find((p) => programInfo(p)?.role === "nft-market");
  return id ? programInfo(id).name : null;
}

function explainNft(tx, card, viewer, legs) {
  const nftLegs = legs.filter((l) => l.nft);
  const pay = legs.filter((l) => !l.nft);
  const market = nftMarket(tx);
  const venue = market ? venueFact(market) : null;
  const ev = heliusNftTrusted(tx) ? tx.events?.nft : undefined;
  const heliusType = tx.type || "UNKNOWN";
  card.kind = "nft";

  // 1) Helius NFT event (verified label)
  if (ev && ev.type) {
    const mint = ev.nfts?.[0]?.mint;
    const price = ev.amount ? solFact(ev.amount) : null;
    const buyer = ev.buyer, seller = ev.seller;
    card.evidence.push(`Helius NFT event ${ev.type}`);
    if (ev.type === "NFT_SALE" || ev.type === "COMPRESSED_NFT_SALE") {
      if (buyer === viewer) card.sentence = { key: venue ? "nft.buy_on" : "nft.buy", facts: { nft: nftFact(mint), price, venue } };
      else if (seller === viewer) card.sentence = { key: venue ? "nft.sell_on" : "nft.sell", facts: { nft: nftFact(mint), price, venue } };
      else card.sentence = { key: "nft.sale_other", facts: { nft: nftFact(mint), price, buyer: addrFact(buyer), seller: addrFact(seller) } };
    } else if (/MINT/.test(ev.type)) card.sentence = { key: "nft.mint", facts: { nft: nftFact(mint) } };
    else if (/LISTING/.test(ev.type) && !/CANCEL/.test(ev.type)) card.sentence = { key: venue ? "nft.list_on" : "nft.list", facts: { nft: nftFact(mint), price, venue } };
    else if (/CANCEL_LISTING/.test(ev.type)) card.sentence = { key: "nft.unlist", facts: { nft: nftFact(mint), venue: venue || venueFact("a marketplace") } };
    else if (/BID/.test(ev.type) && !/CANCEL/.test(ev.type)) card.sentence = { key: "nft.bid", facts: { price, venue: venue || venueFact("a marketplace") } };
    else if (/CANCEL_BID/.test(ev.type)) card.sentence = { key: "nft.cancel_bid", facts: { venue: venue || venueFact("a marketplace") } };
    if (card.sentence) {
      card.steps.push(...legSteps(legs), ...feeStep(tx, viewer));
      return card;
    }
  }

  // 2) Helius compressed NFT events
  const bubblegumDecodable = allInstructions(tx).some((ix) => ix.programId === BUBBLEGUM.program && (BUBBLEGUM.ix[toHex(ixBytes(ix).slice(0, 8))] || BUBBLEGUM.other[toHex(ixBytes(ix).slice(0, 8))]));
  const comp = heliusNftTrusted(tx) && !bubblegumDecodable ? (tx.events?.compressed || [])[0] : undefined;
  if (comp) {
    card.evidence.push(`Helius compressed NFT event ${comp.type}`);
    if (/MINT/.test(comp.type)) card.sentence = { key: comp.newLeafOwner === viewer || !comp.newLeafOwner ? "nft.mint_c" : "nft.mint_c_other", facts: { nft: nftFact(comp.assetId), to: addrFact(comp.newLeafOwner) } };
    else if (/TRANSFER/.test(comp.type)) {
      if (comp.oldLeafOwner === viewer) card.sentence = { key: "nft.sent", facts: { nft: nftFact(comp.assetId), to: addrFact(comp.newLeafOwner) } };
      else if (comp.newLeafOwner === viewer) card.sentence = { key: "nft.received", facts: { nft: nftFact(comp.assetId), from: addrFact(comp.oldLeafOwner) } };
      else card.sentence = { key: "nft.moved_other", facts: { nft: nftFact(comp.assetId), from: addrFact(comp.oldLeafOwner), to: addrFact(comp.newLeafOwner) } };
    } else if (/BURN/.test(comp.type)) card.sentence = { key: "nft.burn", facts: { nft: nftFact(comp.assetId) } };
    if (card.sentence) {
      card.steps.push(...feeStep(tx, viewer));
      return card;
    }
  }

  // 3) Balance-based: an NFT moved in or out of the viewer's wallet.
  const nIn = nftLegs.find((l) => l.raw > 0n);
  const nOut = nftLegs.find((l) => l.raw < 0n);
  const paidOut = pay.find((l) => l.raw < 0n);
  const paidIn = pay.find((l) => l.raw > 0n);
  const mintedHere = (m) => (tx.tokenTransfers || []).some((t) => t.mint === m && !t.fromUserAccount && !t.fromTokenAccount);
  if (nIn && mintedHere(nIn.mint)) {
    card.sentence = { key: paidOut ? "nft.mint_paid" : "nft.mint", facts: { nft: nftFact(nIn.mint), price: paidOut ? amountFact(-paidOut.raw, paidOut.mint, paidOut.decimals) : null } };
  } else if (nIn && paidOut && market) {
    card.sentence = { key: "nft.buy_on", facts: { nft: nftFact(nIn.mint), price: amountFact(-paidOut.raw, paidOut.mint, paidOut.decimals), venue } };
  } else if (nOut && paidIn && market) {
    card.sentence = { key: "nft.sell_on", facts: { nft: nftFact(nOut.mint), price: amountFact(paidIn.raw, paidIn.mint, paidIn.decimals), venue } };
  } else if (nIn && !paidOut) {
    const from = counterpartiesFrom(tx, viewer, "in", nIn.mint)[0];
    card.sentence = { key: "nft.received", facts: { nft: nftFact(nIn.mint), from: addrFact(from) } };
    if (market) card.bestGuess = null;
  } else if (nOut && !paidIn && !market) {
    const to = counterpartiesFrom(tx, viewer, "out", nOut.mint)[0];
    card.sentence = { key: "nft.sent", facts: { nft: nftFact(nOut.mint), to: addrFact(to) } };
  } else if (nOut && !paidIn && market) {
    card.sentence = { key: "nft.list_on", facts: { nft: nftFact(nOut.mint), venue } };
    card.bestGuess = { key: "bg.nft_escrow", facts: { venue }, part: "action" };
  } else if (nIn || nOut) {
    card.sentence = { key: "nft.swap", facts: { nft: nftFact((nIn || nOut).mint) } };
    card.bestGuess = { key: "bg.nft_unclear", facts: {}, part: "action" };
  }
  if (card.sentence) {
    card.steps.push(...legSteps(legs), ...rentSteps(tx, viewer), ...feeStep(tx, viewer));
    if (market) card.steps.push({ key: "step.venue", facts: { venue } });
    return card;
  }

  // 4) No NFT token moved (Metaplex Core assets and compressed NFTs aren't token balances).
  //    Use the marketplace / Bubblegum program's own log line when we have it.
  const marketId = programsUsed(tx).find((p) => programInfo(p)?.role === "nft-market");
  const names = marketId ? logNames(tx, marketId) : [];
  const solLeg = pay.find((l) => l.mint === SOL_MINT) || pay[0];
  if (names.length) {
    card.evidence.push(`${programInfo(marketId).name} program log: ${names.join(", ")}`);
    const n = names.join(",");
    if (/Sell/i.test(n) && solLeg && solLeg.raw > 0n) card.sentence = { key: "nft.sell_on_noid", facts: { price: amountFact(solLeg.raw, solLeg.mint, solLeg.decimals), venue } };
    else if (/ExecuteSale/i.test(n) && solLeg && solLeg.raw < 0n) card.sentence = { key: "nft.buy_on_noid", facts: { price: amountFact(-solLeg.raw, solLeg.mint, solLeg.decimals), venue } };
    else if (/ExecuteSale/i.test(n) && solLeg && solLeg.raw > 0n) card.sentence = { key: "nft.sell_on_noid", facts: { price: amountFact(solLeg.raw, solLeg.mint, solLeg.decimals), venue } };
    else if (/CancelBid|CloseBid|CancelBuy/i.test(n)) card.sentence = { key: "nft.cancel_bid", facts: { venue } };
    // On Magic Eden, "Buy"/"BuyV2" without ExecuteSale places an offer (a bid); the SOL that moves is the deposit for it.
    else if (/Bid|^Buy|,Buy/i.test(n)) card.sentence = { key: "nft.bid", facts: { venue } };
    else if (/Delist|CancelSell|Unlist/i.test(n)) card.sentence = { key: "nft.unlist_noid", facts: { venue } };
    else if (/List|Sell/i.test(n)) card.sentence = { key: "nft.list_noid", facts: { venue } };
    else if (/Sell/i.test(n) || /Buy/i.test(n)) {
      card.sentence = { key: "nft.trade_other", facts: { venue } };
    }
    if (card.sentence) {
      card.steps.push(...legSteps(legs), ...feeStep(tx, viewer));
      return card;
    }
  }
  const cOps = allInstructions(tx)
    .filter((ix) => ix.programId === BUBBLEGUM.program)
    .map((ix) => ({ ix, def: BUBBLEGUM.ix[toHex(ixBytes(ix).slice(0, 8))] || BUBBLEGUM.other[toHex(ixBytes(ix).slice(0, 8))] }))
    .filter((o) => o.def);
  if (cOps.length) {
    const acc = (o, k) => (o.def[k] !== undefined ? o.ix.accounts?.[o.def[k]] : undefined);
    card.evidence.push(`Bubblegum instructions: ${cOps.map((o) => o.def.name).join(", ")} (decoded with the official IDL)`);
    const mints = cOps.filter((o) => /^mint/.test(o.def.name));
    const transfers = cOps.filter((o) => /^transfer/.test(o.def.name));
    const burns = cOps.filter((o) => /^burn/.test(o.def.name));
    if (mints.length) {
      const to = acc(mints[0], "newOwner");
      if (to === viewer) card.sentence = { key: mints.length > 1 ? "nft.mint_c_many" : "nft.mint_c", facts: { count: mints.length } };
      else card.sentence = { key: mints.length > 1 ? "nft.mint_c_many_other" : "nft.mint_c_other", facts: { to: addrFact(to), count: mints.length } };
    } else if (transfers.length) {
      const from = acc(transfers[0], "owner");
      const to = acc(transfers[0], "newOwner");
      if (from === viewer) card.sentence = { key: "nft.sent_c", facts: { to: addrFact(to) } };
      else if (to === viewer) card.sentence = { key: "nft.received_c", facts: { from: addrFact(from) } };
      else card.sentence = { key: "nft.moved_c_other", facts: { from: addrFact(from), to: addrFact(to) } };
      if (transfers.length > 1) card.steps.push({ key: "step.c_count", facts: { count: transfers.length } });
    } else if (burns.length) card.sentence = { key: "nft.burn_c", facts: {} };
    else if (cOps[0].def.group) card.sentence = { key: `nft.${cOps[0].def.group}_c`, facts: {} };
    if (card.sentence) {
      card.steps.push(...legSteps(pay));
      card.steps.push({ key: "step.program", facts: { program: programFact(BUBBLEGUM.program) } });
      const other = programsUsed(tx).find((p) => !isInfra(p) && !programInfo(p));
      if (other) card.steps.push({ key: "step.unverified_program", facts: { program: programFact(other) } });
      card.steps.push(...feeStep(tx, viewer));
      return card;
    }
  }
  if (marketId || NFT_TYPES.test(heliusType)) {
    // We know a marketplace was involved but not what happened.
    const v = venue || venueFact("an NFT marketplace");
    if (solLeg) {
      card.sentence = { key: solLeg.raw < 0n ? "nft.paid_market" : "nft.got_market", facts: { amount: amountFact(solLeg.raw < 0n ? -solLeg.raw : solLeg.raw, solLeg.mint, solLeg.decimals), venue: v } };
    } else {
      card.sentence = { key: "nft.used_market", facts: { venue: v } };
    }
    card.bestGuess = { key: "bg.nft_action_unknown", facts: { venue: v }, part: "action" };
    card.steps.push(...legSteps(legs), ...feeStep(tx, viewer));
    return card;
  }
  return null;
}

function swapVenue(tx) {
  const ids = programsUsed(tx);
  // An aggregator that is really in the transaction is the app the user used; Helius's "source" may name
  // the first exchange it routed through instead.
  const agg = ids.find((p) => programInfo(p)?.role === "swap" && programInfo(p).aggregator);
  if (agg) return { name: programInfo(agg).name, verified: true, how: `verified aggregator program ${agg}` };
  const label = HELIUS_SOURCE_NAMES[tx.source];
  if (label) return { name: label, verified: true, how: `Helius source ${tx.source}` };
  const dex = ids.find((p) => programInfo(p)?.role === "swap");
  if (dex) return { name: programInfo(dex).name, verified: true, how: `verified DEX program ${dex}` };
  return null;
}

function explainSwap(tx, card, viewer, legs) {
  const out = legs.filter((l) => l.raw < 0n).sort((a, b) => (a.mint === SOL_MINT ? -1 : 0));
  const inn = legs.filter((l) => l.raw > 0n);
  const pick = (arr) => arr.find((l) => tokenInfo(l.mint).verified && l.mint !== SOL_MINT) || arr.find((l) => tokenInfo(l.mint).verified) || arr[0];
  let sentL = pick(out);
  let gotL = pick(inn);
  // Deposits paid to open token accounts are not part of the trade; take them out of the SOL leg.
  const rent = rentPaid(tx, viewer).lamports;
  if (rent > 0n) {
    if (sentL.mint === SOL_MINT && -sentL.raw > rent) sentL = { ...sentL, raw: sentL.raw + rent };
    if (gotL.mint === SOL_MINT) gotL = { ...gotL, raw: gotL.raw + rent };
  }
  const sent = amountFact(-sentL.raw, sentL.mint, sentL.decimals);
  // If part of what the swap returned was passed straight on to someone else (a payment or app fee),
  // show the full amount received and list the onward transfers as their own steps.
  const grossIn = gotL.mint === SOL_MINT ? 0n : (tx.tokenTransfers || []).filter((t) => t.toUserAccount === viewer && t.mint === gotL.mint).reduce((a, t) => a + transferRaw(t), 0n);
  const onward = gotL.mint === SOL_MINT ? [] : (tx.tokenTransfers || []).filter((t) => t.fromUserAccount === viewer && t.mint === gotL.mint && t.toUserAccount && t.toUserAccount !== viewer);
  const useGross = grossIn > gotL.raw && onward.length > 0;
  const got = amountFact(useGross ? grossIn : gotL.raw, gotL.mint, gotL.decimals);
  const venue = swapVenue(tx);
  card.kind = "swap";
  if (venue) {
    card.sentence = { key: "swap.on", facts: { sent, got, venue: venueFact(venue.name) } };
    card.evidence.push(venue.how);
    card.bestGuess = tokenBestGuess(sent, got);
  } else if (tx.type === "SWAP") {
    card.sentence = { key: "swap.plain", facts: { sent, got } };
    card.evidence.push("Helius type SWAP");
    card.bestGuess = tokenBestGuess(sent, got);
  } else {
    const unknown = programsUsed(tx).find((p) => !isInfra(p) && !programInfo(p));
    card.sentence = { key: "swap.guess", facts: { sent, got } };
    card.bestGuess = { key: "bg.unverified_swap", facts: { program: programFact(unknown || "") }, part: "action" };
  }
  card.steps.push({ key: "step.swap_gave", facts: { amount: sent } }, { key: "step.swap_got", facts: { amount: got } });
  if (useGross) for (const t of onward.slice(0, 4)) card.steps.push({ key: "step.then_sent", facts: { amount: amountFact(transferRaw(t), t.mint, transferDecimals(t)), to: addrFact(t.toUserAccount) } });
  const extra = legs.filter((l) => l !== sentL && l !== gotL);
  card.steps.push(...legSteps(extra), ...rentSteps(tx, viewer), ...feeStep(tx, viewer));
  if (venue) card.steps.push({ key: "step.venue", facts: { venue: venueFact(venue.name) } });
  return card;
}

function explainTransfer(tx, card, viewer, legs, appPrograms) {
  const out = legs.filter((l) => l.raw < 0n);
  const inn = legs.filter((l) => l.raw > 0n);
  const main = out[0] || inn[0];
  const dir = out.length ? "out" : "in";
  const amount = amountFact(main.raw < 0n ? -main.raw : main.raw, main.mint, main.decimals);
  const parties = counterpartiesFrom(tx, viewer, dir, main.mint);
  card.kind = "transfer";
  const viaApp = appPrograms.length > 0;
  const verifiedApp = appPrograms.find((p) => programInfo(p));
  if (!viaApp || (verifiedApp && parties.length)) {
    if (dir === "out") {
      card.sentence = parties.length > 1
        ? { key: "transfer.sent_many", facts: { amount, count: parties.length } }
        : { key: "transfer.sent", facts: { amount, to: addrFact(parties[0] || "") } };
    } else {
      card.sentence = parties.length > 1
        ? { key: "transfer.received_many", facts: { amount, count: parties.length } }
        : { key: "transfer.received", facts: { amount, from: addrFact(parties[0] || "") } };
    }
    card.evidence.push(viaApp ? `transfer through verified program ${programInfo(verifiedApp).name}` : "only System/Token programs involved");
    card.bestGuess = tokenBestGuess(amount);
  } else if (verifiedApp) {
    card.sentence = { key: dir === "out" ? "transfer.sent_app" : "transfer.received_app", facts: { amount, program: programFact(verifiedApp) } };
    card.evidence.push(`verified program ${programInfo(verifiedApp).name}`);
    card.bestGuess = tokenBestGuess(amount);
  } else if (parties.length === 1) {
    card.sentence = { key: dir === "out" ? "transfer.sent_unverified_to" : "transfer.received_unverified_from", facts: { amount, who: addrFact(parties[0]) } };
    card.bestGuess = { key: "bg.unverified_app_transfer", facts: { program: programFact(appPrograms[0]) }, part: "action" };
  } else {
    card.sentence = { key: dir === "out" ? "transfer.sent_unverified" : "transfer.received_unverified", facts: { amount } };
    card.bestGuess = { key: "bg.unverified_app_transfer", facts: { program: programFact(appPrograms[0]) }, part: "action" };
  }
  if (dir === "in" && main.mint === SOL_MINT && main.raw <= 10_000n) card.steps.push({ key: "step.dust", facts: {} });
  if (dir === "out" && parties.length > 1) for (const p of parties.slice(0, 5)) card.steps.push({ key: "step.to", facts: { to: addrFact(p) } });
  if (legs.length > 1) card.steps.push(...legSteps(legs));
  if (appPrograms.length) card.steps.push({ key: verifiedApp ? "step.program" : "step.unverified_program", facts: { program: programFact(verifiedApp || appPrograms[0]) } });
  if (!verifiedApp) addProgramWords(tx, card, appPrograms);
  card.steps.push(...rentSteps(tx, viewer), ...feeStep(tx, viewer));
  return card;
}

function explainThirdPartyTransfer(tx, card, viewer) {
  // The viewer only paid the fee (or isn't involved). Describe the biggest movement between others.
  const tt = (tx.tokenTransfers || []).find((t) => t.fromUserAccount && t.toUserAccount && t.fromUserAccount !== t.toUserAccount);
  const nt = (tx.nativeTransfers || []).filter((n) => n.fromUserAccount !== n.toUserAccount).sort((a, b) => b.amount - a.amount)[0];
  if (tt) {
    card.sentence = { key: "transfer.other", facts: { from: addrFact(tt.fromUserAccount), to: addrFact(tt.toUserAccount), amount: amountFact(transferRaw(tt), tt.mint, transferDecimals(tt)) } };
  } else if (nt && nt.amount > 0) {
    card.sentence = { key: "transfer.other", facts: { from: addrFact(nt.fromUserAccount), to: addrFact(nt.toUserAccount), amount: solFact(nt.amount) } };
  } else return null;
  card.kind = "transfer";
  card.you = false;
  card.steps.push(...feeStep(tx, viewer));
  return card;
}

function tradedBothWays(tx, wallet) {
  const sent = (tx.tokenTransfers || []).some((t) => t.fromUserAccount === wallet);
  const got = (tx.tokenTransfers || []).some((t) => t.toUserAccount === wallet);
  return sent && got;
}

// Whose point of view to tell the story from when no wallet was searched (a bare signature):
// the fee payer if their balances moved, otherwise the signer or token owner whose balances moved most.
export function pickPerspective(tx) {
  const moved = (w) => {
    const d = walletDeltas(tx, w);
    return d.tokens.size > 0 || d.sol > SOL_DUST || d.sol < -SOL_DUST;
  };
  const score = (w) =>
    (tx.tokenTransfers || []).filter((t) => t.fromUserAccount === w || t.toUserAccount === w).length +
    (tx.nativeTransfers || []).filter((t) => t.fromUserAccount === w || t.toUserAccount === w).length;
  const candidates = [tx.feePayer, ...(tx._signers || []).filter((s) => s !== tx.feePayer)].filter((w) => w && moved(w));
  if (!candidates.length) return tx.feePayer;
  return candidates.reduce((best, w) => (score(w) > score(best) ? w : best), candidates[0]);
}

function closeAccounts(tx) {
  return allInstructions(tx).filter((ix) => ix._parsed?.type === "closeAccount" || (ix.programId?.startsWith("Token") && ixBytes(ix)[0] === 9 && ixBytes(ix).length === 1)).length;
}


// The official Solana Mobile SKR buy-and-burn wallet (see burn.js for sources). Two kinds of transaction:
// the daily burn (the wallet burns SKR it holds) and the buy that feeds it (SKR arrives by swap).
function explainBuyBurn(tx, card) {
  const burnRaw = officialBurnRaw(allInstructions(tx));
  if (burnRaw !== null) {
    card.kind = "burn";
    card.you = false;
    card.sentence = { key: "bb.burned", facts: { amount: burnAmountFact(burnRaw) } };
    card.evidence.push(`SPL Token burn of the SKR mint, signed by the official buy-and-burn wallet ${BURN_WALLET}`);
    card.steps.push({ key: "bb.step_burn", facts: { amount: burnAmountFact(burnRaw) } }, { key: "bb.step_how", facts: {} });
    return card;
  }
  const into = (tx.tokenTransfers || []).filter((t) => t.mint === SKR_MINT && t.toUserAccount === BURN_WALLET && t.fromUserAccount && t.fromUserAccount !== BURN_WALLET);
  const paidFor = (tx.tokenTransfers || []).some((t) => t.mint !== SKR_MINT && t.fromUserAccount && t.fromUserAccount !== BURN_WALLET);
  if (!into.length || !paidFor) return null;
  const raw = into.reduce((a, t) => a + transferRaw(t), 0n);
  const venue = swapVenue(tx);
  card.kind = "burn";
  card.you = false;
  const amount = burnAmountFact(raw);
  if (venue) card.sentence = { key: "bb.bought", facts: { amount } };
  else {
    card.sentence = { key: "bb.bought_guess", facts: { amount } };
    card.bestGuess = { key: "bg.bb_unverified_venue", facts: {}, part: "action" };
  }
  card.evidence.push(`SKR arrived in the official buy-and-burn wallet ${BURN_WALLET} by a swap${venue ? " (" + venue.how + ")" : ""}`);
  card.steps.push({ key: "bb.step_bought", facts: { amount, venue: venueFact(venue ? venue.name : "an app we couldn't verify") } }, { key: "bb.step_how", facts: {} });
  return card;
}

// True when no account's SOL or tokens changed, apart from the network fee the fee payer paid.
function noBalancesChanged(tx) {
  if (!hasAccountData(tx)) return !(tx.nativeTransfers || []).length && !(tx.tokenTransfers || []).length;
  return tx.accountData.every((a) => {
    let native = BigInt(a.nativeBalanceChange || 0);
    if (a.account === tx.feePayer) native += BigInt(tx.fee || 0);
    return native === 0n && !(a.tokenBalanceChanges || []).some((c) => BigInt(c.rawTokenAmount?.tokenAmount || 0) !== 0n);
  });
}

// Memo-only transactions. Anyone can write a memo and attach other wallets as read-only accounts, so a
// memo with a link can land in a stranger's history. The memo text is carried on the card as plain text.
// Returns the card when it is an unsolicited memo with a link; otherwise notes the memo and returns null
// so the usual explanation is kept.
function explainMemo(tx, card, viewer, signatureOnly) {
  const m = memoOnly(tx);
  if (!m) return null;
  const signed = signersOf(tx).includes(viewer);
  const links = findLinks(m.text);
  const unchanged = noBalancesChanged(tx);
  card.memo = { text: m.text, signed, hasLink: links.length > 0, unsolicited: false, looksLikeScam: false };
  // A bare signature search has no wallet of its own, and is told from the sender's view. Warn there only
  // when the sender attached other wallets that did not sign: the memo-spam blast pattern.
  const attached = signatureOnly && links.length ? attachedWallets(tx) : [];
  const blast = signatureOnly && attached.length > 0;
  if (!links.length || (signed && !blast)) return null;
  card.kind = "memo";
  card.you = false;
  card.memo.unsolicited = true;
  if (blast) {
    card.memo.signatureOnly = true;
    card.memo.attachedCount = attached.length;
    card.sentence = { key: "memo.blast", facts: { count: attached.length } };
  } else card.sentence = { key: "memo.unsolicited", facts: {} };
  card.steps.push({ key: unchanged ? "memo.no_change" : "memo.check_solscan", facts: {} });
  if (blast) card.evidence.push("every instruction is a Memo instruction", attached.length + " wallets that did not sign are attached to the transaction", "the memo contains a web link");
  else card.evidence.push("every instruction is a Memo instruction", "the viewed wallet is not a signer", "the memo contains a web link");
  if (unchanged) card.evidence.push("no SOL or token balance changed, apart from the sender's fee");
  if (hasBait(m.text)) {
    card.memo.looksLikeScam = true;
    card.bestGuess = { key: "bg.memo_pattern", facts: {}, part: "action" };
  }
  card.steps.push({ key: "memo.pattern_note", facts: {} });
  return card;
}

// ---------- entry point ----------
/**
 * @param {any} tx
 * @param {{ viewer?: string, signatureOnly?: boolean }} [opts] signatureOnly: true when the user searched a bare transaction signature, so no wallet was chosen.
 */
export function explainTransaction(tx, { viewer, signatureOnly = false } = {}) {
  viewer = viewer || pickPerspective(tx);
  const card = base(tx, viewer);
  card.solscanUrl = `https://solscan.io/tx/${tx.signature}`;

  if (tx.transactionError) return finish(explainFailed(tx, card, viewer));

  const memo = explainMemo(tx, card, viewer, signatureOnly);
  if (memo) return finish(memo);

  const bb = explainBuyBurn(tx, card);
  if (bb) return finish(bb);

  const ids = programsUsed(tx);
  if (ids.includes(SKR_STAKING.program)) {
    const r = explainSkrStaking(tx, card, viewer);
    if (r) return finish(r);
  }

  const { legs, sol } = legsOf(tx, viewer);
  const appPrograms = ids.filter((id) => !isInfra(id));
  const hasAggregator = ids.some((p) => programInfo(p)?.aggregator) || tx.type === "SWAP";

  const poolId = ids.find((p) => programInfo(p)?.role === "stake-pool");
  if (poolId && !hasAggregator) {
    const r = explainStakePool(tx, card, viewer, poolId, legs);
    if (r) return finish(r);
  }

  if (ids.includes("Stake11111111111111111111111111111111111111") && !poolId) {
    const r = explainNativeStake(tx, card, viewer, stakeOps(tx));
    if (r) return finish(r);
  }
  if (/^(STAKE_SOL|UNSTAKE_SOL|WITHDRAW_STAKE|STAKE_TOKEN|UNSTAKE_TOKEN)/.test(tx.type || "") && !legs.some((l) => l.nft)) {
    const lamports = sol < 0n ? -sol : sol;
    card.kind = /UNSTAKE|WITHDRAW/.test(tx.type) ? "unstake" : "stake";
    card.sentence = { key: card.kind === "stake" ? "sol.stake_helius" : "sol.unstake_helius", facts: { amount: solFact(lamports) } };
    card.evidence.push(`Helius type ${tx.type}`);
    card.steps.push(...feeStep(tx, viewer));
    return finish(card);
  }

  const nftish = legs.some((l) => l.nft) || (heliusNftTrusted(tx) && (NFT_TYPES.test(tx.type || "") || tx.events?.nft || (tx.events?.compressed || []).length)) || ids.some((p) => ["nft", "nft-market"].includes(programInfo(p)?.role));
  if (nftish && !(hasAggregator && !legs.some((l) => l.nft))) {
    const r = explainNft(tx, card, viewer, legs);
    if (r) return finish(r);
  }

  const fungible = legs.filter((l) => !l.nft);
  const outs = fungible.filter((l) => l.raw < 0n);
  const ins = fungible.filter((l) => l.raw > 0n);
  if (outs.length && ins.length && !legs.some((l) => l.nft)) return finish(explainSwap(tx, card, viewer, legs));
  const venue = swapVenue(tx);
  if (venue && (outs.length || ins.length) && !(outs.length && ins.length) && tradedBothWays(tx, viewer)) {
    const leg = outs[0] || ins[0];
    card.kind = "swap";
    card.sentence = { key: leg.raw < 0n ? "swap.roundtrip_down" : "swap.roundtrip_up", facts: { amount: amountFact(leg.raw < 0n ? -leg.raw : leg.raw, leg.mint, leg.decimals), venue: venueFact(venue.name) } };
    card.evidence.push(venue.how, "the wallet both sent and received tokens in the same trade");
    card.steps.push({ key: "step.roundtrip", facts: {} }, ...feeStep(tx, viewer));
    return finish(card);
  }
  if (!legs.some((l) => !l.nft && l.mint !== SOL_MINT) && sol > 0n && allInstructions(tx).some((ix) => ix._parsed?.program === "address-lookup-table" && ix._parsed.type === "closeLookupTable")) {
    card.kind = "other";
    card.sentence = { key: "other.close_table", facts: { amount: solFact(sol) } };
    card.evidence.push("Address Lookup Table program closeLookupTable instruction");
    card.steps.push(...feeStep(tx, viewer));
    return finish(card);
  }
  if (outs.length === 1 && !ins.length) {
    const burn = allInstructions(tx).find((ix) => /^burn(Checked)?$/.test(ix._parsed?.type || "") && ix._parsed.info.mint === outs[0].mint);
    const movedOn = (tx.tokenTransfers || []).some((t) => t.fromUserAccount === viewer && t.mint === outs[0].mint && t.toUserAccount);
    if (burn && !movedOn) {
      const by = burn._parsed.info.authority || burn._parsed.info.multisigAuthority;
      const amount = amountFact(-outs[0].raw, outs[0].mint, outs[0].decimals);
      card.kind = "other";
      card.sentence = by === viewer || (tx._signers || []).includes(viewer) ? { key: "burn.you", facts: { amount } } : { key: "burn.other", facts: { amount, by: addrFact(by) } };
      card.evidence.push("Token program burn instruction on the viewer's token account");
      card.bestGuess = tokenBestGuess(amount);
      card.steps.push(...legSteps(legs), ...feeStep(tx, viewer));
      return finish(card);
    }
  }
  if ((outs.length || ins.length) && !(outs.length && ins.length)) return finish(explainTransfer(tx, card, viewer, fungible, appPrograms));

  // Nothing of the viewer's moved.
  const closes = closeAccounts(tx);
  if (closes && sol > 0n) {
    card.kind = "other";
    card.sentence = { key: closes > 1 ? "other.close_many" : "other.close", facts: { count: closes, amount: solFact(sol) } };
    card.steps.push(...feeStep(tx, viewer));
    return finish(card);
  }
  const swapVen = swapVenue(tx);
  if (tx.feePayer === viewer && !legs.length && swapVen && (tx.tokenTransfers || []).some((t) => t.fromUserAccount && t.toUserAccount && t.fromUserAccount !== viewer && t.toUserAccount !== viewer)) {
    // A relayer/sponsor paid the fee for someone else's trade; none of the viewer's own balances moved.
    card.kind = "swap";
    card.you = false;
    card.sentence = { key: "swap.sponsored", facts: { venue: venueFact(swapVen.name) } };
    card.evidence.push(swapVen.how, "the viewer only paid the fee");
    card.steps.push(...feeStep(tx, viewer));
    return finish(card);
  }
  if (tx.feePayer === viewer || !legs.length) {
    const r = appPrograms.length === 0 ? explainThirdPartyTransfer(tx, card, viewer) : null;
    if (r) return finish(r);
  }
  return finish(explainUnknown(tx, card, viewer, legs, appPrograms));
}

function explainUnknown(tx, card, viewer, legs, appPrograms) {
  card.kind = "unknown";
  const label = HELIUS_SOURCE_NAMES[tx.source];
  const known = appPrograms.find((p) => programInfo(p));
  if (label) card.sentence = { key: "unknown.used", facts: { program: venueFact(label) } };
  else if (known && tx.feePayer !== viewer && !legs.length && !(tx._signers || []).includes(viewer)) card.sentence = { key: "unknown.mentioned_known", facts: { program: programFact(known) } };
  else if (known && logNames(tx, known).length && !legs.length) {
    const names = [...new Set(logNames(tx, known))].slice(0, 3).map(humanizeName);
    card.sentence = { key: "unknown.used_to", facts: { program: programFact(known), actions: venueFact(names.join(" and ")) } };
    card.evidence.push(`${programInfo(known).name} program log: ${logNames(tx, known).join(", ")}`);
  } else if (known) card.sentence = { key: "unknown.used", facts: { program: programFact(known) } };
  else if (appPrograms.length && tx.feePayer !== viewer && !legs.length && !(tx._signers || []).includes(viewer)) card.sentence = { key: "unknown.mentioned", facts: { program: programFact(appPrograms[0]) } };
  else if (appPrograms.length) card.sentence = { key: "unknown.unrecognized", facts: { program: programFact(appPrograms[0]) } };
  else card.sentence = { key: "unknown.nothing", facts: {} };
  card.steps.push(...legSteps(legs));
  for (const p of appPrograms.slice(0, 3)) card.steps.push({ key: programInfo(p) ? "step.program" : "step.unverified_program", facts: { program: programFact(p) } });
  addProgramWords(tx, card, appPrograms);
  card.steps.push(...feeStep(tx, viewer));
  return card;
}

// For programs we haven't verified, show the names they wrote in their own logs, labelled as their words only.
function addProgramWords(tx, card, appPrograms) {
  for (const p of appPrograms.filter((x) => !programInfo(x)).slice(0, 2)) {
    const names = [...new Set(logNames(tx, p))].slice(0, 3);
    if (names.length) card.steps.push({ key: "step.program_words", facts: { names: venueFact(names.join(", ")) } });
  }
}

function finish(card) {
  card.isBestGuess = !!card.bestGuess;
  return card;
}

export { PROGRAMS };
