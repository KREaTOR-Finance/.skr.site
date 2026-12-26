// SeekerScan inside skr.site: the plain-language explorer and SKR metrics.
// Ported from seekerscan/web/main.js (the round-one standalone app). The parser and wording come from
// seekerscan/src unchanged; only the data layer differs: everything is read through skr.site's API
// routes (./client.js), which call Helius on the server. There is no key entry anywhere.
import { detectQuery } from "@/seekerscan/src/detect.js";
import { explainTransaction, pickPerspective } from "@/seekerscan/src/explain.js";
import { renderCard, renderLine, t } from "@/seekerscan/src/render.js";
import { formatRaw, shortAddress } from "@/seekerscan/src/format.js";
import { tokenInfo, rememberMetadataSymbol } from "@/seekerscan/src/tokens.js";
import { BURN_WALLET, BURN_SOURCES, burnSentence, solscanTx, solscanAccount } from "@/seekerscan/src/burn.js";
import { flipNum, mountFlips } from "@/seekerscan/web/flipnum.js";
import { getWallet, getTransaction, getAssetSymbols, resolveSkr, reverseSkr, loadBurnMetrics } from "./client.js";
import { clearSaved, readSaved, rememberSearch, savedChipsHtml } from "@/app/lib/savedSearches.js";

let $ = () => null;
let main = null;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ICONS = {
  transfer: '<path d="M7 17 17 7M9 7h8v8"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  stake: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  unstake: '<path d="M12 21V9M7 14l5-5 5 5M5 4h14"/>',
  nft: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m4 16 5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="8.5" r="1.5"/>',
  failed: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  memo: '<path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17h.01"/>',
  unknown: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
  other: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  burn: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.4.9 2.2 1.7 2.7C10.5 8.7 10.8 5.8 12 3z"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.unknown}</svg>`;
const extIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';

const names = {}; // address -> name.skr (verified via AllDomains)
let renderToken = 0;

function segHtml(segs) {
  return segs
    .map((s) => {
      const cls = [s.mono && "mono", s.uncertain && "uncertain", s.link && "addr", s.named && "named"].filter(Boolean).join(" ");
      const data = s.link ? ` data-addr="${esc(s.address)}"` : "";
      return cls || data ? `<span class="${cls}"${data}>${esc(s.text)}</span>` : esc(s.text);
    })
    .join("");
}

function timeLabel(ts) {
  if (!ts) return "";
  return new Date(ts * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function dayLabel(ts) {
  if (!ts) return "Unknown date";
  const d = new Date(ts * 1000);
  const today = new Date();
  const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function cardHtml(card) {
  const r = renderCard(card, { names });
  const fee = formatRaw(BigInt(card.feeLamports || 0), 9);
  const failed = card.status === "failed";
  const steps = r.steps.map((s) => `<li>${segHtml(s)}</li>`).join("");
  return `<article class="panel card ${esc(card.kind)}">
    <div class="type" aria-hidden="true">${icon(card.kind)}</div>
    <div>
      ${r.memo?.looksLikeScam ? `<p class="memo-flag">${esc(r.memo.scamLabel)}</p>` : ""}
      <p class="sentence">${segHtml(r.sentence)}</p>
      ${r.memo ? memoHtml(r.memo) : ""}
      ${r.bestGuess ? `<button class="bg-tag" data-why aria-expanded="false">${esc(t("ui.bestGuess"))}</button><div class="bg-why" hidden>${segHtml(r.bestGuess)}</div>` : ""}
      <div class="meta"><span class="dot${failed ? " bad" : ""}" title="${esc(t(failed ? "ui.failed" : "ui.success"))}"></span><span>${esc(t(failed ? "ui.failed" : "ui.success"))}</span><i>·</i><span>${esc(timeLabel(card.timestamp))}</span><i>·</i><span class="mono">${esc(fee)} SOL</span> ${esc(t("ui.fee"))}</div>
      ${steps && card.kind === "memo" ? `<ul class="memo-steps">${steps}</ul>` : steps ? `<details><summary>${esc(t("ui.whatHappened"))}</summary><ol>${steps}</ol></details>` : ""}
      <a class="solscan" href="${esc(card.solscanUrl)}" target="_blank" rel="noopener">${extIcon}${esc(t("ui.viewOnSolscan"))}</a>
    </div>
  </article>`;
}

// Memo text is shown as plain text only. esc() turns any HTML into characters, and nothing here makes a link.
function memoHtml(memo) {
  return `<div class="memo-box"><small>${esc(memo.label)}</small><p class="memo-text">${esc(memo.text)}</p></div>`;
}

function friendly(e) {
  const m = String(e?.message || e || "");
  if (/too many requests|429|rate/i.test(m)) return "Solana is busy right now. Wait a few seconds and try again.";
  if (/couldn't reach skr\.site/i.test(m)) return "Couldn't reach skr.site. Check your connection and try again.";
  if (m && m.length <= 120 && !/HTTP|api-key|unexpected|rpc|fetch|json|undefined|null/i.test(m)) return m;
  return "We couldn't read that just now. Please try again in a moment.";
}
function loading(msg) {
  main.innerHTML = `<div class="sk-wrap" role="status" aria-live="polite"><span class="sr">${esc(msg)}</span>
    <span class="sk sk-title"></span><span class="sk sk-big"></span><span class="sk sk-card"></span><span class="sk sk-card"></span></div>`;
}
function errorState(msg) {
  main.innerHTML = `<div class="state err"><p>${esc(friendly(msg))}</p><button class="chip" data-retry>Try again</button></div>`;
}

function home() {
  $("#ss-q").value = "";
  main.innerHTML = `<section class="hero">
    <h1 class="display">SeekerScan</h1>
    <p>Explains a wallet, a transaction, or a .skr name in plain words.</p>
    ${savedChipsHtml(readSaved(), "data-q")}
    <div class="chips">
      <button class="chip" data-q="uGujZcby6SeccpSXnHfujHjUVZYeUUDdAdQ89se2KPR8N1NjdHFGXPd16sVqJy34VdYidrGMPzzwFfaXczUSUZ4">A Solana Mobile burn</button>
      <a class="chip" href="/ecosystem">SKR metrics</a>
      <a class="chip" href="/passport">Passport</a>
    </div>
  </section>`;
}

async function nameLabels(addresses, token) {
  const todo = [...new Set(addresses)].filter((a) => a && !(a in names)).slice(0, 6);
  for (const a of todo) {
    names[a] = null;
    const n = await reverseSkr(a);
    if (token !== renderToken) return false;
    if (n) names[a] = n;
  }
  return true;
}

function factAddresses(card) {
  const out = [];
  const walk = (o) => {
    if (!o || typeof o !== "object") return;
    if (o.t === "addr" && o.address) out.push(o.address);
    Object.values(o).forEach(walk);
  };
  walk(card.sentence);
  return out;
}

async function enrichTokens(txs) {
  const mints = new Set();
  for (const tx of txs) for (const tt of tx.tokenTransfers || []) if (tt.mint && !tokenInfo(tt.mint).verified) mints.add(tt.mint);
  try {
    const found = await getAssetSymbols([...mints]);
    for (const [m, v] of Object.entries(found)) rememberMetadataSymbol(m, v.symbol, v.decimals);
  } catch {
    /* names are optional */
  }
}

function wireCards(root) {
  root.querySelectorAll("[data-why]").forEach((b) =>
    b.addEventListener("click", () => {
      const box = b.nextElementSibling;
      box.hidden = !box.hidden;
      b.setAttribute("aria-expanded", String(!box.hidden));
    }),
  );
  root.querySelectorAll("[data-addr]").forEach((el) => el.addEventListener("click", () => (location.hash = `#/w/${el.dataset.addr}`)));
}

async function walletView(address, knownName) {
  const token = ++renderToken;
  loading("Reading this wallet…");
  try {
    const [{ balances: bal, history: hist }, name] = await Promise.all([getWallet(address), knownName ? Promise.resolve(knownName) : reverseSkr(address)]);
    if (token !== renderToken) return;
    if (name) names[address] = name;
    let txs = hist.txs;
    let next = hist.next;
    await enrichTokens(txs);
    const cards = () => txs.map((tx) => explainTransaction(tx, { viewer: address }));
    const draw = () => {
      const list = cards();
      let html = `<section class="panel wallet">
        <h1 class="${name ? "display" : "mono"}">${esc(name || shortAddress(address))}</h1>
        <div class="addr"><span class="mono">${esc(shortAddress(address))}</span><button id="copyAddr">Copy address</button></div>
        <div class="bal"><div><small>SOL</small><b class="mono">${flipNum("bal-sol:" + address, formatRaw(bal.lamports, 9))}</b></div><div><small>SKR</small><b class="mono">${flipNum("bal-skr:" + address, formatRaw(bal.skrRaw, 6, { maxFraction: 2 }))}</b></div></div>
      </section>`;
      if (!list.length) html += `<div class="state">No transactions found for this wallet.</div>`;
      let day = "";
      for (const c of list) {
        const d = dayLabel(c.timestamp);
        if (d !== day) {
          html += `<h3 class="day">${esc(d)}</h3>`;
          day = d;
        }
        html += cardHtml(c);
      }
      if (next) html += `<button class="more" id="more">Load older</button>`;
      main.innerHTML = html;
      mountFlips(main);
      wireCards(main);
      $("#copyAddr")?.addEventListener("click", () => copy(address));
      $("#more")?.addEventListener("click", async (e) => {
        e.target.textContent = "Loading…";
        e.target.disabled = true;
        try {
          const page = (await getWallet(address, next)).history;
          if (token !== renderToken) return;
          await enrichTokens(page.txs);
          txs = txs.concat(page.txs);
          next = page.next;
          draw();
        } catch (err) {
          e.target.textContent = friendly(err);
        }
      });
      return list;
    };
    const list = draw();
    const ok = await nameLabels(list.flatMap(factAddresses), token);
    if (ok && token === renderToken) draw();
  } catch (e) {
    if (token === renderToken) errorState(e);
  }
}

async function txView(signature) {
  const token = ++renderToken;
  loading("Reading this transaction…");
  try {
    const tx = await getTransaction(signature);
    if (token !== renderToken) return;
    await enrichTokens([tx]);
    const viewer = pickPerspective(tx);
    const draw = () => {
      const card = explainTransaction(tx, { viewer, signatureOnly: true });
      main.innerHTML = `<p class="seen">Told from the point of view of <span class="addr mono" data-addr="${esc(viewer)}">${esc(names[viewer] || shortAddress(viewer))}</span>, who signed it.</p>${cardHtml(card)}`;
      wireCards(main);
      return card;
    };
    const card = draw();
    const ok = await nameLabels([viewer, ...factAddresses(card)], token);
    if (ok && token === renderToken) draw();
  } catch (e) {
    if (token === renderToken) errorState(e);
  }
}

async function skrView(name) {
  const token = ++renderToken;
  loading(`Looking up ${name}…`);
  try {
    const owner = await resolveSkr(name);
    if (token !== renderToken) return;
    if (!owner) return errorState(`${name} isn't registered yet, or it couldn't be found on AllDomains.`);
    names[owner] = name;
    location.replace(`#/w/${owner}`);
  } catch (e) {
    if (token === renderToken) errorState(e);
  }
}


const when = (ts) => new Date(ts * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
function ago(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - ts);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  const d = Math.round(s / 86400);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
const skrText = (raw, maxFraction = 2) => `${formatRaw(BigInt(raw) + 5n * 10n ** BigInt(5 - maxFraction), 6, { maxFraction })} SKR`; // rounds to the shown digits

async function metricsView() {
  const token = ++renderToken;
  loading("Counting SKR burns on-chain…");
  let m;
  try {
    m = await loadBurnMetrics();
  } catch (e) {
    if (token === renderToken) errorState(e);
    return;
  }
  if (token !== renderToken) return;
  const last = m.last;
  const recent = m.recent
    .slice(0, 5)
    .map((b) => `<li><p class="sentence">${segHtml(renderLine(burnSentence(b.raw), { you: false, names }))}</p><div class="meta"><span>${esc(when(b.time))}</span><i>·</i><span>${esc(ago(b.time))}</span></div><a class="solscan" href="${esc(solscanTx(b.sig))}" target="_blank" rel="noopener">${extIcon}${esc(t("ui.viewOnSolscan"))}</a></li>`)
    .join("");
  const status = m.liveError
    ? `Couldn't reach the network just now, so these numbers are the saved count from ${esc(when(m.snapshotAsOf))}. Newer burns aren't included yet.`
    : m.partial
      ? "Some very recent transactions couldn't be checked, so the total may be slightly behind."
      : `Checked live ${esc(when(m.fetchedAt))}${m.liveCount ? `, including ${m.liveCount} new burn${m.liveCount === 1 ? "" : "s"} since the app's saved history` : ""}.`;
  main.innerHTML = `<section class="panel bb">
    <div class="bbhead"><div class="type" aria-hidden="true">${icon("burn")}</div><div><h2>Buy &amp; Burn</h2><span class="official">Official Solana Mobile program</span></div></div>
    <p class="bbwhy">Every day, Solana Mobile uses part of its validator and Seed Vault Wallet revenue to buy SKR on the open market and burn it. <a href="${esc(BURN_SOURCES.announcement)}" target="_blank" rel="noopener">Source: Solana Mobile</a></p>
    <div class="bigstat"><small>Total burned</small><b class="mono">${flipNum("burn-total", skrText(m.total))}</b><span>${esc(m.percent)} of the 10 billion SKR initial supply</span></div>
    <div class="bal">
      <div><small>Last burn</small><b class="mono">${flipNum("burn-last", skrText(last.raw, 0))}</b><em>${esc(when(last.time))} · ${esc(ago(last.time))}</em></div>
      <div><small>Burns so far</small><b class="mono">${flipNum("burn-count", String(m.count))}</b><em>since ${esc(when(m.first.time).replace(/, .*$/, ""))}, one a day</em></div>
      ${m.supplyRaw ? `<div><small>SKR supply now</small><b class="mono">${flipNum("burn-supply", formatRaw(m.supplyRaw, 6, { maxFraction: 0 }))}</b><em>read from the token itself</em></div>` : ""}
      <div><small>Spent on buys</small><b class="mono">${flipNum("burn-spent", formatRaw(m.spent.usdcRaw, 6, { maxFraction: 0 }) + " USDC")}</b><em>through ${esc(when(m.spent.asOf).replace(/, .*$/, ""))}, ${m.spent.buys} buys</em></div>
    </div>
    <button class="bg-tag" data-why aria-expanded="false">${esc(t("ui.bestGuess"))}: USDC spent</button>
    <div class="bg-why" hidden>We added up the USDC that left the wallet that pays for each purchase (${esc(shortAddress(m.spent.funder))}). Solana Mobile hasn't published that wallet, so we can't confirm it's theirs. The numbers fit the official first monthly order of $24,573 (28 daily buys of $877.61), and the amount is saved in the app, not read live.</div>
    <h3 class="day" style="margin-top:20px">Recent burns</h3>
    <ul class="burns">${recent}</ul>
    <a class="solscan" href="${esc(solscanAccount(BURN_WALLET))}" target="_blank" rel="noopener">${extIcon}Official wallet ${esc(shortAddress(BURN_WALLET))} on Solscan</a>
    <p class="note">Each burn is a plain SPL Token burn signed by the official wallet and tagged with the memo "Solana Mobile burn". The total is counted from the chain: history up to ${esc(when(m.snapshotAsOf))} is saved in the app and anything newer is read live. ${status}</p>
    <p class="note">Buy &amp; burn is separate from staking, and staking rewards are unchanged. <a href="${esc(BURN_SOURCES.dashboard)}" target="_blank" rel="noopener">Solana Mobile's own dashboard</a></p>
  </section>
  <p class="note">Prices, volume and buys and sells aren't shown yet.</p>`;
  mountFlips(main);
  wireCards(main);
}

function aboutView() {
  ++renderToken;
  main.innerHTML = `<section class="panel settings">
    <h2>Where explanations come from</h2>
    <p class="muted" style="font-size:13.5px;line-height:1.55;margin:0">Helius parsed transactions, the chain's own balance changes and program logs, programs on our verified list (each checked against its official docs), the SKR staking program's published IDL, AllDomains for .skr names, and Jupiter's verified token list. Anything that leans on something else is marked <b>Best guess</b>, and you can tap the tag to see why.</p>
    <p class="note">Browsing SKR.site is read-only. It signs only Passport record edits you approve, and never moves funds. <a href="/privacy">Privacy</a> · <a href="/support">Support</a> · <a href="/terms">Terms</a></p>
  </section>`;
}

function copy(text) {
  navigator.clipboard?.writeText(text).catch(() => {});
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  let m;
  if ((m = h.match(/^\/w\/(\w+)/))) {
    $("#ss-q").value = names[m[1]] || m[1];
    return walletView(m[1], names[m[1]]);
  }
  if ((m = h.match(/^\/tx\/(\w+)/))) {
    $("#ss-q").value = m[1];
    return txView(m[1]);
  }
  if ((m = h.match(/^\/skr\/([\w.-]+)/))) return skrView(m[1]);
  if (h === "/metrics") {
    location.replace("/ecosystem");
    return;
  }
  if (h === "/about" || h === "/settings") $("#ss-q").value = "";
  if (h === "/about" || h === "/settings") return aboutView();
  ++renderToken;
  home();
}

// Saves a submitted wallet or .skr name (signatures are skipped by rememberSearch).
function remember(query) {
  const d = detectQuery(query);
  if (d.kind === "wallet" || d.kind === "skr") rememberSearch(d.kind === "skr" ? d.name : d.address);
}

function go(query) {
  remember(query);
  const d = detectQuery(query);
  if (d.kind === "wallet") location.hash = `#/w/${d.address}`;
  else if (d.kind === "signature") location.hash = `#/tx/${d.signature}`;
  else if (d.kind === "skr") location.hash = `#/skr/${d.name}`;
  else if (d.kind === "invalid") errorState("That isn't a wallet address, a transaction signature or a .skr name.");
}

// Mounts the explorer into the page. Returns a cleanup function for React.
export function mount(root) {
  $ = (s) => root.querySelector(s);
  main = $("#ss-main");
  $("#ss-search").addEventListener("submit", (e) => {
    e.preventDefault();
    $("#ss-q").blur();
    go($("#ss-q").value);
  });
  main.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-q]");
    if (chip) return go(chip.dataset.q);
    if (e.target.closest("[data-saved-clear]")) {
      clearSaved();
      return home();
    }
    const jump = e.target.closest("[data-go]");
    if (jump) location.hash = jump.dataset.go;
    if (e.target.closest("[data-retry]")) route();
  });
  window.addEventListener("hashchange", route);
  route();
  return () => {
    window.removeEventListener("hashchange", route);
    ++renderToken;
  };
}

// Mounts only the live SKR metrics (the Ecosystem page). Returns a cleanup function for React.
export function mountMetrics(root) {
  $ = (s) => root.querySelector(s);
  main = $("#ss-main");
  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-retry]")) metricsView();
  });
  metricsView();
  return () => {
    ++renderToken;
  };
}
