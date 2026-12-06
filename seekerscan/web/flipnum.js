// Flip-digit counter for metric numbers (Inter + JetBrains Mono type system).
// - Progressive: the markup is plain text; mountFlips() upgrades it in place.
// - Motion is transform/opacity only (WAAPI) so it stays smooth on mid-range Android.
// - prefers-reduced-motion (or no WAAPI): the plain text is left exactly as is.
// - Screen readers get one text node; the animated digits are aria-hidden.
const TEAL = "#00c9a7";
const last = new Map(); // key -> last shown text, so only real changes animate again
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDigit = (c) => c >= "0" && c <= "9";

export const flipNum = (key, text, cls = "") =>
  `<fx-flip class="flip${cls ? " " + cls : ""}" data-flip="${esc(key)}" data-text="${esc(text)}">${esc(text)}</fx-flip>`;

function mk(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

export function setFlip(el, text, { fromZero = false } = {}) {
  const key = el.dataset.flip;
  const prev = last.get(key);
  last.set(key, text);
  el.dataset.text = text;
  if (prev === text || reduced() || typeof el.animate !== "function") {
    if (el.textContent !== text && !el.querySelector(".fd")) el.textContent = text;
    else if (el.querySelector(".fd")) el.replaceChildren(...build(text, text, false));
    return;
  }
  const from = prev ?? (fromZero ? text.replace(/\d/g, "0") : text);
  el.replaceChildren(...build(text, from, true));
}

function build(text, from, animate) {
  const sr = mk("fx-sr", "sr", text);
  const vis = mk("fx-v", null);
  vis.setAttribute("aria-hidden", "true");
  const a = [...text], b = [...from];
  const off = b.length - a.length; // align from the right when the length changes
  let n = 0;
  a.forEach((ch, i) => {
    if (!isDigit(ch)) { vis.append(document.createTextNode(ch)); return; }
    const oc = b[i + off];
    const cell = mk("fx-d", "fd");
    const face = mk("fx-n", "fn", ch);
    cell.append(face);
    vis.append(cell);
    if (!animate || oc === ch) return;
    const from0 = isDigit(oc) ? oc : "0";
    const delay = Math.min(n++, 10) * 38;
    const ghost = mk("fx-o", "fo", from0);
    cell.append(ghost);
    ghost.animate(
      [{ transform: "perspective(220px) rotateX(0)", opacity: 1 }, { transform: "perspective(220px) rotateX(92deg)", opacity: 0 }],
      { duration: 360, delay, easing: "cubic-bezier(.4,.1,.6,1)", fill: "forwards" },
    ).onfinish = () => ghost.remove();
    face.animate(
      [
        { transform: "perspective(220px) rotateX(-92deg)", opacity: 0, color: TEAL },
        { transform: "perspective(220px) rotateX(8deg)", opacity: 1, color: TEAL, offset: 0.7 },
        { transform: "perspective(220px) rotateX(0)", opacity: 1 },
      ],
      { duration: 600, delay: delay + 40, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" },
    );
  });
  return [sr, vis];
}

export function mountFlips(root = document) {
  root.querySelectorAll("[data-flip]:not([data-flip-done])").forEach((el) => {
    el.dataset.flipDone = "1";
    setFlip(el, el.dataset.text, { fromZero: true });
  });
}
