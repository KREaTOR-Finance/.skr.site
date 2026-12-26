import "./polyfills.js";
import { detectQuery } from "../src/detect.js";
import { explainTransaction, pickPerspective } from "../src/explain.js";
import { renderCard, renderLine, t } from "../src/render.js";
import { formatRaw, shortAddress } from "../src/format.js";
import { tokenInfo, rememberMetadataSymbol } from "../src/tokens.js";
import { getBalances, getWalletHistory, getTransaction, getAssetSymbols, sourceLabel } from "../src/api.js";
import { resolveSkr, reverseSkr } from "../src/names.js";
import { loadBurnMetrics } from "../src/burnMetrics.js";
import { BURN_WALLET, BURN_SOURCES, burnSentence, solscanTx, solscanAccount } from "../src/burn.js";
import { flipNum, mountFlips } from "./flipnum.js";
import { hasHeliusKey, hasNative, saveHeliusKey, clearHeliusKey } from "../src/net.js";

const $ = (s) => document.querySelector(s);
const main = $("#main");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ICONS = {
  transfer: '<path d="M7 17 17 7M9 7h8v8"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  stake: '<path d="M12 3v12M7 10l5 5 5-5M5 20h14"/>',
  unstake: '<path d="M12 21V9M7 14l5-5 5 5M5 4h14"/>',
  nft: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m4 16 5-5 4 4 2-2 5 5"/><circle cx="15.5" cy="8.5" r="1.5"/>',
  failed: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
  unknown: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
  other: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  burn: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.4.9 2.2 1.7 2.7C10.5 8.7 10.8 5.8 12 3z"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.unknown}</svg>`;
const extIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';

const names = {}; // address -> name.skr (verified via AllDomains)
let renderToken = 0;

function updateBadge() {
  const b = $("#srcBadge");
  const live = sourceLabel() === "helius";
  b.textContent = live ? "Helius" : "Public RPC";
  b.className = "src" + (live ? " live" : "");
}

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
      <p class="sentence">${segHtml(r.sentence)}</p>
      ${r.bestGuess ? `<button class="bg-tag" data-why aria-expanded="false">${esc(t("ui.bestGuess"))}</button><div class="bg-why" hidden>${segHtml(r.bestGuess)}</div>` : ""}
      <div class="meta"><span class="dot${failed ? " bad" : ""}" title="${esc(t(failed ? "ui.failed" : "ui.success"))}"></span><span>${esc(t(failed ? "ui.failed" : "ui.success"))}</span><i>·</i><span>${esc(timeLabel(card.timestamp))}</span><i>·</i><span class="mono">${esc(fee)} SOL</span> ${esc(t("ui.fee"))}</div>
      ${steps ? `<details><summary>${esc(t("ui.whatHappened"))}</summary><ol>${steps}</ol></details>` : ""}
      <a class="solscan" href="${esc(card.solscanUrl)}" target="_blank" rel="noopener">${extIcon}${esc(t("ui.viewOnSolscan"))}</a>
    </div>
  </article>`;
}

function loading(msg) {
  main.innerHTML = `<div class="state"><div class="spinner"></div>${esc(msg)}</div>`;
}
function errorState(msg) {
  main.innerHTML = `<div class="state err">${esc(msg)}</div>`;
}

function home() {
  $("#q").value = "";
  main.innerHTML = `<section class="hero">
    <h1 class="display">Every transaction, in plain words.</h1>
    <p>Paste a wallet, a transaction or a .skr name. SeekerScan reads it straight from Solana and tells you what happened. Read-only: it never asks to connect or sign.</p>
    <div class="chips">
      <button class="chip" data-q="raven.skr">raven.skr</button>
      <button class="chip" data-go="#/metrics">SKR metrics</button>
      <button class="chip" data-q="5rfFLBUp5YPr6rC2g1KBBW8LGZBcZ8Lvs7gKAdgrBjmQvFf6EKkgc5cpAQUTwGxDJbNqtLYkjV5vS5zVK4tb6JtP">A sample transaction</button>
    </div>
    ${hasHeliusKey() ? "" : `<div class="banner" style="margin-top:22px">Running on the free public Solana network, which is slower and can miss incoming token transfers. Add a free Helius key in <a href="#/settings">Settings</a> for full history.</div>`}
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
    const [bal, hist, name] = await Promise.all([getBalances(address), getWalletHistory(address), knownName ? Promise.resolve(knownName) : reverseSkr(address)]);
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
      if (hist.source === "public") html += `<p class="note">Public network mode: showing recent activity that names this wallet directly. Incoming token transfers may be missing until a Helius key is added.</p>`;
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
          const page = await getWalletHistory(address, { before: next });
          if (token !== renderToken) return;
          await enrichTokens(page.txs);
          txs = txs.concat(page.txs);
          next = page.next;
          draw();
        } catch (err) {
          e.target.textContent = err.message;
        }
      });
      return list;
    };
    const list = draw();
    const ok = await nameLabels(list.flatMap(factAddresses), token);
    if (ok && token === renderToken) draw();
  } catch (e) {
    if (token === renderToken) errorState(e.message || String(e));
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
    if (token === renderToken) errorState(e.message || String(e));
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
    if (token === renderToken) errorState(e.message || String(e));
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
    if (token === renderToken) errorState(e.message || String(e));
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
  main.innerHTML = `<h3 class="day">SKR metrics</h3>
  <section class="panel bb">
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
  <p class="note">More SKR metrics (staking, buys and sells, prices, volume) are coming.</p>`;
  mountFlips(main);
  wireCards(main);
}

function settingsView() {
  ++renderToken;
  const has = hasHeliusKey();
  main.innerHTML = `<section class="panel settings">
    <h2>Helius key</h2>
    <p class="muted" style="font-size:14px;line-height:1.5;margin:0">A free key from helius.dev gives full, fast history with Helius's verified labels. It's stored only on this phone, inside the app, and is never shown again or sent anywhere except Helius.</p>
    <div class="banner">${has ? '<span class="ok">A key is saved.</span> SeekerScan is using Helius.' : "No key saved. SeekerScan is using the free public Solana network."}</div>
    ${hasNative() ? `<label for="key">Paste a new key</label><input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx">
    <div class="row"><button class="btn" id="saveKey">Save key</button>${has ? '<button class="btn ghost" id="clearKey">Remove</button>' : ""}</div><p class="note" id="keyMsg"></p>` : `<p class="note">Keys can only be saved in the Android app.</p>`}
    <h2 style="margin-top:22px">Where explanations come from</h2>
    <p class="muted" style="font-size:13.5px;line-height:1.55;margin:0">Helius parsed transactions, the chain's own balance changes and program logs, programs on our verified list (each checked against its official docs), the SKR staking program's published IDL, AllDomains for .skr names, and Jupiter's verified token list. Anything that leans on something else is marked <b>Best guess</b>, and you can tap the tag to see why.</p>
    <p class="note">SeekerScan is read-only. It never connects a wallet and never signs anything. Version ${esc(globalThis.SEEKERSCAN_VERSION || "dev")}.</p>
  </section>`;
  $("#saveKey")?.addEventListener("click", () => {
    const v = $("#key").value.trim();
    const msg = $("#keyMsg");
    if (!/^[A-Za-z0-9-]{20,80}$/.test(v)) {
      msg.textContent = "That doesn't look like a Helius key.";
      return;
    }
    saveHeliusKey(v);
    $("#key").value = "";
    updateBadge();
    settingsView();
  });
  $("#clearKey")?.addEventListener("click", () => {
    clearHeliusKey();
    updateBadge();
    settingsView();
  });
}

function copy(text) {
  if (window.SeekerNative?.copy) window.SeekerNative.copy(text);
  else navigator.clipboard?.writeText(text);
}

function route() {
  updateBadge();
  const h = decodeURIComponent(location.hash.slice(1));
  let m;
  if ((m = h.match(/^\/w\/(\w+)/))) {
    $("#q").value = names[m[1]] || m[1];
    return walletView(m[1], names[m[1]]);
  }
  if ((m = h.match(/^\/tx\/(\w+)/))) {
    $("#q").value = m[1];
    return txView(m[1]);
  }
  if ((m = h.match(/^\/skr\/([\w.-]+)/))) return skrView(m[1]);
  if (h === "/settings") return settingsView();
  if (h === "/metrics") return metricsView();
  ++renderToken;
  home();
}

function go(query) {
  const d = detectQuery(query);
  if (d.kind === "wallet") location.hash = `#/w/${d.address}`;
  else if (d.kind === "signature") location.hash = `#/tx/${d.signature}`;
  else if (d.kind === "skr") location.hash = `#/skr/${d.name}`;
  else if (d.kind === "invalid") errorState("That isn't a wallet address, a transaction signature or a .skr name.");
}

$("#searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  $("#q").blur();
  go($("#q").value);
});
main.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-q]");
  if (chip) go(chip.dataset.q);
  const jump = e.target.closest("[data-go]");
  if (jump) location.hash = jump.dataset.go;
});
$("#homeBtn").addEventListener("click", () => (location.hash = "#/"));
$("#metricsBtn").addEventListener("click", () => (location.hash = "#/metrics"));
$("#settingsBtn").addEventListener("click", () => (location.hash = "#/settings"));
window.addEventListener("hashchange", route);
route();
