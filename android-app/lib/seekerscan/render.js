// Renders template keys + facts into display segments. No HTML here, so any UI (web, native) can use it.
import en from "./i18n/en.js";
import { formatRaw, shortAddress } from "./format.js";
import { SKR_STAKING } from "./programs.js";
import { BURN_WALLET } from "./burn.js";

const LOCALES = { en };
let current = "en";
export function setLocale(l) {
  if (LOCALES[l]) current = l;
}
export function t(key) {
  return LOCALES[current][key] ?? LOCALES.en[key] ?? key;
}

const WELL_KNOWN = {
  [SKR_STAKING.vault]: "the SKR staking vault",
  [BURN_WALLET]: "the Seeker buy-and-burn wallet",
};

export function factText(f, ctx = {}) {
  if (f == null) return { text: t("ui.someone") };
  if (typeof f === "number") return { text: String(f), mono: true };
  switch (f.t) {
    case "amount": {
      const value = formatRaw(BigInt(f.raw), f.decimals ?? 0);
      if (f.symbol) return { text: `${value} ${f.symbol}`, mono: true, tokenPart: f.fromMetadata };
      return { text: `${value} ${t("ui.unknownToken")} (${shortAddress(f.mint)})`, mono: true, copy: f.mint };
    }
    case "addr": {
      if (!f.address) return { text: t("ui.someone") };
      const name = ctx.names?.[f.address] || WELL_KNOWN[f.address];
      return { text: name || shortAddress(f.address), mono: !name, address: f.address, link: true, named: !!name };
    }
    case "program":
      return { text: f.name || shortAddress(f.id), mono: !f.name, address: f.id };
    case "nft":
      return { text: f.mint ? `${t("ui.anNft")} (${shortAddress(f.mint)})` : t("ui.anNft"), address: f.mint };
    case "text":
      return { text: f.value };
    default:
      return { text: String(f.value ?? "") };
  }
}

function pickTemplate(key, you) {
  const tpl = t(key);
  if (typeof tpl === "object") return you ? tpl.you : tpl.other;
  return tpl;
}

// Returns [{ text, mono?, uncertain?, address? }]
export function renderLine(entry, { you = true, names, bestGuessPart } = {}) {
  if (!entry) return [];
  const tpl = pickTemplate(entry.key, you);
  const segments = [];
  const re = /\[\[(\w+):([^\]]+)\]\]|\{(\w+)\}/g;
  const pushText = (s, extra = {}) => s && segments.push({ text: s, ...extra });
  const expand = (s, extra) => {
    let last = 0;
    s.replace(/\{(\w+)\}/g, (m, name, idx) => {
      pushText(s.slice(last, idx), extra);
      const seg = factText(entry.facts?.[name], { names });
      segments.push({ ...seg, ...extra, ...(bestGuessPart === "token" && seg.tokenPart ? { uncertain: true } : {}) });
      last = idx + m.length;
      return m;
    });
    pushText(s.slice(last), extra);
  };
  let last = 0;
  let m;
  while ((m = re.exec(tpl))) {
    pushText(tpl.slice(last, m.index));
    if (m[1]) expand(m[2], bestGuessPart === m[1] ? { uncertain: true } : {});
    else expand(m[0], {});
    last = re.lastIndex;
  }
  pushText(tpl.slice(last));
  return segments;
}

export function renderPlain(entry, opts) {
  return renderLine(entry, opts).map((s) => s.text).join("");
}

export function renderCard(card, { names } = {}) {
  const part = card.bestGuess?.part;
  return {
    sentence: renderLine(card.sentence, { you: card.you, names, bestGuessPart: part }),
    steps: card.steps.map((s) => renderLine(s, { you: card.you, names })),
    bestGuess: card.bestGuess ? renderLine(card.bestGuess, { names }) : null,
    // Memo text is returned as-is (already cleaned) so each UI shows it as plain text, never as a link.
    memo: card.memo && card.memo.text ? { text: card.memo.text, label: t("memo.label"), unsolicited: !!card.memo.unsolicited, looksLikeScam: !!card.memo.looksLikeScam, scamLabel: t("memo.looksLikeScam") } : null,
  };
}
