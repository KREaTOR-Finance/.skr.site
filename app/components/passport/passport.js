// SKR Passport: a 3D card (three.js) built only from facts read on-chain through skr.site's API:
// the .skr name (AllDomains), the Seeker Genesis Token check, SKR liquid / staked / yield (SKR staking
// program) and SOL balance. Drag to spin, tap to flip. Stamps and trophies are earned only, from the
// shared rules in app/lib/passportEarned.ts (also returned by /api/passport/view).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { reverseSkr, getWallet } from "../seekerscan/client.js";
import { clearSaved, readSaved, rememberSearch, savedChipsHtml } from "@/app/lib/savedSearches.js";
import { detectQuery } from "@/seekerscan/src/detect.js";
import { formatRaw, shortAddress } from "@/seekerscan/src/format.js";
import { canvasFonts, loadCanvasFonts } from "./fonts.js";
import { earnedFor } from "@/app/lib/passportEarned";
import { disposeDeep, particles, runFx, mountShelf } from "./fx.js";

const FONT = canvasFonts();
// Card back, two separate rows under the balances: event stamps (top) and trophies (bottom).
const stampSpot = (i) => ({ x: 80 + i * 76, y: 414 });
const EVENT_R = 29;
const trophySpot = (i) => ({ x: 78 + i * 64, y: 482 });
const TROPHY_R = 24;
const SEEN_LS = "skrPassport.trophies.seen";

const COLORS = [["Teal", "#00c9a7"], ["Chrome", "#cfd3d6"], ["Violet", "#9b7bff"], ["Solar", "#ffb547"], ["Coral", "#ff6b6b"], ["Ice", "#5ab8ff"]];
const LS = "skrPassport.v1";
const W = 1024, H = 640, CW = 1.6, CH = 1.0;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n, d = 0) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export function localChainDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function mount(root, opts = {}) {
  // opts.locked / opts.data / opts.query: used on name.skr.site so the card is this holder only.
  const $ = (s) => root.querySelector(s);
  const locked = !!opts.locked;
  const state = Object.assign({ color: 0, last: "" }, JSON.parse(localStorage.getItem(LS) || "null") || {});
  const save = () => localStorage.setItem(LS, JSON.stringify({ color: state.color, last: locked ? state.last : (state.last || "") }));
  const accent = () => COLORS[state.color][1];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data = opts.data ? { ...opts.data } : null; // { name, address, sgt, liquid, staked, yieldEarned, sol, picture, earned }
  if (data && !data.earned) data.earned = earnedFor(data);
  // Event stamps shown on the back (visible ones only, hidden excluded). Filled by the Stamps section.
  let eventStamps = [];
  let eventStampsOwner = null;
  let shownStamps = 0;
  let pendingStampRun = false;
  let selTrophy = 0;
  let pulse = 0;
  const cardFx = [];
  let backPivot = null, stampRun = null, shelfCtl = null, revealTimer = 0;
  const logo = new Image();
  logo.src = "/brand/raven-s.jpg";
  let picImg = null;
  function gatewayPicture(url) {
    const value = String(url || "").trim();
    if (!value) return "";
    if (/^(https?:\/\/|data:|javascript:|blob:)/i.test(value) && !/^https:\/\//i.test(value)) return "";
    if (/^https:\/\//i.test(value)) return value;
    const ipfs = value.match(/^ipfs:\/\/(?:ipfs\/)?([A-Za-z0-9._\-\/]+)$/i);
    if (ipfs) return "https://ipfs.io/ipfs/" + ipfs[1].replace(/^\/+/, "");
    if (/^Qm[1-9A-HJ-NP-Za-km-z]{44,}$/.test(value) || /^bafy[a-z0-9]+$/i.test(value)) return "https://ipfs.io/ipfs/" + value;
    const ar = value.match(/^ar(?:weave|wv)?:\/\/([A-Za-z0-9_-]+)$/i);
    if (ar) return "https://arweave.net/" + ar[1];
    return "";
  }
  function applyPicture(url) {
    const src = gatewayPicture(url);
    if (!src) { picImg = null; return; }
    const im = new Image();
    im.crossOrigin = "anonymous";
    const timer = setTimeout(() => {
      im.onload = im.onerror = null;
      if (picImg === im) picImg = null;
      showPicTip("broken");
      redraw();
    }, 8000);
    im.onload = () => { clearTimeout(timer); picImg = im; redraw(); };
    im.onerror = () => { clearTimeout(timer); if (picImg === im) picImg = null; showPicTip("broken"); redraw(); };
    im.src = src;
  }
  if (data?.picture) applyPicture(data.picture);

  // ---------- 2D faces ----------
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  function chromeText(ctx, txt, x, y, size, align = "left") {
    ctx.save(); ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.font = `800 ${size}px ${FONT.display}`;
    if ("letterSpacing" in ctx) ctx.letterSpacing = -size * 0.02 + "px";
    const w = ctx.measureText(txt).width, x0 = align === "left" ? x : align === "right" ? x - w : x - w / 2;
    for (let i = 7; i >= 1; i--) { ctx.fillStyle = `rgb(0,${Math.round(150 - i * 13)},${Math.round(125 - i * 11)})`; ctx.fillText(txt, x + i * 0.9, y + i * 0.9); }
    const g = ctx.createLinearGradient(x0, y - size * 0.5, x0 + w * 0.35, y + size * 0.55);
    [[0, "#fbfbfb"], [0.3, "#bdbfc0"], [0.5, "#6d7170"], [0.7, "#e9ebeb"], [1, "#9aa0a0"]].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillText(txt, x, y); ctx.restore();
  }
  function fit(ctx, txt, max, start, weight = 800) { let fs = start; do { ctx.font = `${weight} ${fs}px ${FONT.display}`; fs -= 2; } while (ctx.measureText(txt).width > max && fs > 22); return fs + 2; }
  function cardBase(ctx) {
    const a = accent();
    ctx.clearRect(0, 0, W, H); rr(ctx, 0, 0, W, H, 44); ctx.save(); ctx.clip();
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#1a1d1c"); g.addColorStop(0.55, "#0d0f0f"); g.addColorStop(1, "#050606"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const rg = ctx.createRadialGradient(140, 60, 10, 140, 60, 620); rg.addColorStop(0, a + "55"); rg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = a + "1c"; ctx.lineWidth = 1.4;
    for (let k = 0; k < 26; k++) { ctx.beginPath(); for (let x = 0; x <= W; x += 8) { const y = H * 0.5 + Math.sin(x / 90 + k * 0.35) * (70 + k * 6) + Math.cos(x / 37 + k) * 10; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
    ctx.restore(); rr(ctx, 16, 16, W - 32, H - 32, 34); ctx.lineWidth = 2.5; ctx.strokeStyle = a + "bb"; ctx.stroke();
  }
  function drawFront(ctx) {
    cardBase(ctx); const a = accent(), d = data;
    if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 46, 40, 64, 64);
    chromeText(ctx, "SKR PASSPORT", 122, 70, 30);
    ctx.font = `500 17px ${FONT.mono}`; ctx.fillStyle = "#9a9a9a"; ctx.textAlign = "left"; ctx.fillText(d ? "READ-ONLY · SOLANA SEEKER" : "SAMPLE CARD", 124, 100);
    ctx.beginPath(); ctx.arc(190, 370, 124, 0, 7); ctx.fillStyle = a; ctx.shadowColor = a; ctx.shadowBlur = 30; ctx.fill(); ctx.shadowBlur = 0;
    ctx.save(); ctx.beginPath(); ctx.arc(190, 370, 114, 0, 7); ctx.clip(); ctx.fillStyle = "#0a0a0a"; ctx.fillRect(76, 256, 228, 228);
    if (picImg && picImg.naturalWidth) {
      const s = Math.min(picImg.naturalWidth, picImg.naturalHeight);
      ctx.drawImage(picImg, (picImg.naturalWidth - s) / 2, (picImg.naturalHeight - s) / 2, s, s, 76, 256, 228, 228);
    } else if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 62, 242, 256, 256);
    ctx.restore();
    const title = d ? (d.name || shortAddress(d.address)) : "you.skr";
    const fs = fit(ctx, title, W - 350 - 60, 66); chromeText(ctx, title, 350, 330, fs);
    ctx.font = `500 26px ${FONT.mono}`; ctx.fillStyle = "#b9b9b9"; ctx.fillText(d ? shortAddress(d.address) : "Your wallet", 352, 396);
    const chips = !d ? ["SEARCH YOUR .SKR"] : [d.sgt && "SGT HOLDER", d.name ? ".SKR HOLDER" : (d.liquid + d.staked > 0 && "SKR HOLDER"), d.staked > 0 && "SKR STAKER"].filter(Boolean);
    let x = 352; ctx.font = `600 18px ${FONT.sans}`;
    chips.slice(0, 3).forEach((c) => { const w = ctx.measureText(c).width + 30; rr(ctx, x, 446, w, 40, 20); ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fill(); ctx.strokeStyle = a + "88"; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = "#e8e8e8"; ctx.fillText(c, x + 15, 467); x += w + 10; });
    ctx.font = `500 19px ${FONT.mono}`; ctx.fillStyle = "#7d7d7d"; ctx.fillText(d ? `READ FROM SOLANA · ${localChainDate()}` : "SKR.SITE/PASSPORT", 54, 592);
    ctx.strokeStyle = a + "99"; ctx.lineWidth = 3; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.arc(W - 80, H - 80, k * 12, -0.9, 0.9); ctx.stroke(); }
  }
  function drawBack(ctx) {
    cardBase(ctx); const a = accent(), d = data;
    ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.fillRect(18, 40, W - 36, 86);
    ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.font = `800 34px ${FONT.display}`; ctx.fillStyle = "#e8e8e8"; ctx.fillText("PASSPORT", 50, 84);
    ctx.font = `500 17px ${FONT.mono}`; ctx.fillStyle = "#9a9a9a"; ctx.fillText("ISSUER SKR.SITE · READ-ONLY", 292, 86);
    ctx.textAlign = "right"; ctx.font = `600 26px ${FONT.sans}`; ctx.fillStyle = a; ctx.fillText(d?.name || (d?.address ? shortAddress(d.address) : "you.skr"), W - 50, 84);
    const rows = d ? [["SKR liquid", fmt(d.liquid, 2)], ["SKR staked", fmt(d.staked, 2)], ["Staking yield", fmt(d.yieldEarned, 2)], ["SOL", d.sol]] : [["SKR liquid", "—"], ["SKR staked", "—"], ["Staking yield", "—"], ["SOL", "—"]];
    rows.forEach(([k, v], i) => {
      const col = i % 2, row = Math.floor(i / 2), x = 50 + col * 470, y = 190 + row * 120;
      ctx.textAlign = "left"; ctx.font = `600 20px ${FONT.sans}`; ctx.fillStyle = "#9a9a9a"; ctx.fillText(k.toUpperCase(), x, y);
      ctx.font = `700 44px ${FONT.mono}`; ctx.fillStyle = "#f0f0f0"; ctx.fillText(v, x, y + 50);
    });
    ctx.textAlign = "left";
    // Row 1: event stamps only.
    const stamps = eventStamps.slice(0, 6);
    if (stamps.length) {
      stamps.forEach((e, i) => {
        const p = stampSpot(i);
        if (i < shownStamps) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(e.rot ?? -0.1);
          ctx.globalAlpha = 0.9;
          const ink = e.source === "community" ? "#bebebe" : (e.ink || "#00c9a7");
          ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, EVENT_R, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, EVENT_R - 8, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.font = "800 " + (EVENT_R * 0.3) + "px " + FONT.display;
          ctx.fillText(String(e.stamp?.[0] || "").toUpperCase(), 0, -EVENT_R * 0.22);
          ctx.fillText(String(e.stamp?.[1] || "").toUpperCase(), 0, EVENT_R * 0.1);
          ctx.font = "500 " + (EVENT_R * 0.2) + "px " + FONT.mono;
          ctx.fillText(e.year ? String(e.year) : "ON-CHAIN", 0, EVENT_R * 0.44);
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = "rgba(255,255,255,.16)"; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
          ctx.beginPath(); ctx.arc(p.x, p.y, EVENT_R, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      });
    } else if (d) {
      const p = stampSpot(0);
      ctx.save();
      ctx.strokeStyle = "rgba(232,232,232,.38)"; ctx.lineWidth = 2.5; ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.arc(p.x, p.y, EVENT_R, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // Row 2: trophies, with their own marks.
    const trophies = (d?.earned || []).slice(0, 6);
    trophies.forEach((e, i) => {
      const p = trophySpot(i);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(0, 0, TROPHY_R, 0, Math.PI * 2);
      ctx.fillStyle = e.ink + "22"; ctx.fill();
      ctx.strokeStyle = e.ink; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = e.ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "800 " + (TROPHY_R * 0.42) + "px " + FONT.display;
      ctx.fillText(String(e.stamp?.[0] || "").toUpperCase(), 0, -TROPHY_R * 0.2);
      ctx.fillText(String(e.stamp?.[1] || "").toUpperCase(), 0, TROPHY_R * 0.3);
      ctx.restore();
    });
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,.04)"; ctx.fillRect(18, 520, W - 36, 92);
    const nm = (d?.name || "YOU.SKR").toUpperCase().replace(/[^A-Z0-9]/g, "<");
    const ad = (d?.address || "").toUpperCase().slice(0, 12) || "000000000000";
    ctx.font = `500 25px ${FONT.mono}`; ctx.fillStyle = "#8f8f8f";
    ctx.fillText(("P<SKR<" + nm + "<".repeat(44)).slice(0, 44), 46, 552);
    ctx.fillText((ad + "<<SKR<<READ<ONLY" + "<".repeat(44)).slice(0, 44), 46, 588);
  }

  // ---------- 3D ----------
  const stage = $("#pp-stage");
  const frontC = document.createElement("canvas"), backC = document.createElement("canvas");
  [frontC, backC].forEach((c) => { c.width = W; c.height = H; });
  const fctx = frontC.getContext("2d"), bctx = backC.getContext("2d");
  let renderer = null, scene, camera, card, frontTex, backTex, edgeMat; const sheen = [];
  const forceFlat = opts.flat === true || (typeof location !== "undefined" && new URLSearchParams(location.search).get("flat") === "1");
  try { if (!forceFlat) renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { renderer = null; }
  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const el = renderer.domElement; el.tabIndex = 0; el.setAttribute("role", "img"); el.setAttribute("aria-label", "Your 3D passport card. Press Enter to flip, arrow keys to spin.");
    scene = new THREE.Scene(); const pm = new THREE.PMREMGenerator(renderer); const envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = envMap;
    camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50); camera.position.set(0, 0, 3.6);
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 4); scene.add(key); scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    frontTex = new THREE.CanvasTexture(frontC); backTex = new THREE.CanvasTexture(backC); [frontTex, backTex].forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; });
    card = new THREE.Group(); scene.add(card);
    const shape = new THREE.Shape(), r = 0.07, w = CW / 2, hh = CH / 2;
    shape.moveTo(-w + r, -hh); shape.lineTo(w - r, -hh); shape.quadraticCurveTo(w, -hh, w, -hh + r); shape.lineTo(w, hh - r); shape.quadraticCurveTo(w, hh, w - r, hh); shape.lineTo(-w + r, hh); shape.quadraticCurveTo(-w, hh, -w, hh - r); shape.lineTo(-w, -hh + r); shape.quadraticCurveTo(-w, -hh, -w + r, -hh);
    const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false, curveSegments: 10 }); eg.translate(0, 0, -0.011);
    edgeMat = new THREE.MeshStandardMaterial({ color: accent(), metalness: 0.9, roughness: 0.25 }); card.add(new THREE.Mesh(eg, edgeMat));
    const pg = new THREE.PlaneGeometry(CW, CH);
    backPivot = new THREE.Group(); backPivot.rotation.y = Math.PI; card.add(backPivot);
    const face = (tex, parent) => {
      const mat = new THREE.MeshPhysicalMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.38, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15 });
      const m = new THREE.Mesh(pg, mat); m.position.z = 0.0115; parent.add(m);
      const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uShift: { value: 0 }, uColor: { value: new THREE.Color(1, 1, 1) } },
        vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "uniform float uShift;uniform vec3 uColor;varying vec2 vUv;float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}void main(){vec2 p=(vUv-.5)*vec2(1.6,1.);if(sd(p,vec2(.8,.5),.07)>0.)discard;float t=(vUv.x*.8+vUv.y*.6)-uShift;float b=exp(-pow(t*5.,2.))*.26+exp(-pow((t-.22)*13.,2.))*.13;vec3 c=mix(uColor,vec3(1.),.6);gl_FragColor=vec4(c*b,b);}" });
      const sh = new THREE.Mesh(pg, sm); sh.position.z = 0.0125; parent.add(sh); sheen.push(sm);
      return mat;
    };
    face(frontTex, card); face(backTex, backPivot);

    stage.prepend(el);
  } else {
    // No WebGL: show the flat front face so the card still works. Flip swaps in the back.
    frontC.className = "pp-flat"; backC.className = "pp-flat"; backC.hidden = true;
    stage.prepend(backC); stage.prepend(frontC);
    const tip = $("#pp-gl-tip"); if (tip) tip.hidden = false;
  }

  function redraw() {
    drawFront(fctx); drawBack(bctx);
    if (renderer) { frontTex.needsUpdate = true; backTex.needsUpdate = true; edgeMat.color.set(accent()); sheen.forEach((m) => m.uniforms.uColor.value.set(accent())); }
    root.style.setProperty("--accent", accent());
  }

  let rotY = 0, velY = 0, rotX = 0, target = 0, dragging = false, settling = true, raf = 0, last = performance.now(), T = 0;
  const nearest = (v) => Math.round(v / Math.PI) * Math.PI;
  let flatBack = false;
  const flip = () => {
    if (!renderer) {
      flatBack = !flatBack;
      frontC.hidden = flatBack;
      backC.hidden = !flatBack;
      return;
    }
    target = nearest(rotY) + Math.PI; settling = true; velY = 0;
  };
  if (renderer) {
    const el = renderer.domElement; let sx, sy, lx, t0, moved;
    el.addEventListener("pointerdown", (e) => { dragging = true; settling = false; sx = lx = e.clientX; sy = e.clientY; t0 = performance.now(); moved = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => { if (!dragging) return; const dx = e.clientX - lx; lx = e.clientX; rotY += dx * 0.012; velY = dx * 0.012; rotX = THREE.MathUtils.clamp((e.clientY - sy) * 0.004, -0.45, 0.45); moved = Math.max(moved, Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy)); });
    const up = () => { if (!dragging) return; dragging = false; if (moved < 8 && performance.now() - t0 < 350) flip(); else settling = "inertia"; };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } if (e.key === "ArrowLeft") { target = nearest(rotY) - Math.PI; settling = true; } if (e.key === "ArrowRight") { target = nearest(rotY) + Math.PI; settling = true; } });
  }
  function resize() {
    if (!renderer) return; const w = stage.clientWidth, h = stage.clientHeight; if (!w) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(16)); // visible height per unit of distance (fov 32)
    camera.position.z = Math.max(1.18 / k, 1.74 / (k * camera.aspect));
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(stage); resize();
  function stampDrop(i) {
    if (!backPivot) return;
    const p = stampSpot(i);
    const lx = (p.x / W - 0.5) * CW;
    const ly = (0.5 - p.y / H) * CH;
    const ev = eventStamps[i];
    const col = new THREE.Color(ev?.source === "community" ? "#bebebe" : (ev?.ink || accent()));
    const st = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a504d, metalness: 0.8, roughness: 0.3 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.28, 24), mat);
    handle.rotation.x = Math.PI / 2; handle.position.z = 0.2; st.add(handle);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), mat);
    knob.position.z = 0.36; st.add(knob);
    const footR = (EVENT_R / W) * CW * 1.05;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(footR, footR, 0.06, 40), new THREE.MeshStandardMaterial({ color: col, metalness: 0.4, roughness: 0.35, emissive: col, emissiveIntensity: 0.3 }));
    foot.rotation.x = Math.PI / 2; foot.position.z = 0.03; st.add(foot);
    backPivot.add(st);
    st.position.set(lx, ly, 1.6);
    let hit = false;
    cardFx.push({
      t: 0, dur: 1.25,
      up: (_dt, k) => {
        st.position.z = k < 0.45 ? THREE.MathUtils.lerp(1.6, 0.024, (k / 0.45) ** 2) : k < 0.7 ? 0.024 : THREE.MathUtils.lerp(0.024, 1.8, ((k - 0.7) / 0.3) ** 1.5);
        st.rotation.z = (1 - Math.min(k / 0.45, 1)) * 1.2;
        st.scale.setScalar(k > 0.85 ? Math.max(0.01, 1 - (k - 0.85) / 0.15) : 1);
        if (!hit && k >= 0.45) {
          hit = true;
          pulse = 1;
          shownStamps = i + 1;
          redraw();
          const ring = new THREE.Mesh(new THREE.RingGeometry(footR * 0.9, footR * 1.1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
          ring.position.set(lx, ly, 0.02);
          backPivot.add(ring);
          cardFx.push({ t: 0, dur: 0.7, up: (_d, kk) => { ring.scale.setScalar(1 + kk * 3); ring.material.opacity = 1 - kk; }, end: () => { backPivot.remove(ring); ring.geometry.dispose(); ring.material.dispose(); } });
          particles(backPivot, cardFx, new THREE.Vector3(lx, ly, 0.05), col);
        }
      },
      end: () => { backPivot.remove(st); disposeDeep(st); },
    });
  }

  function startStampRun() {
    const n = Math.min(eventStamps.length, 6);
    if (!n) { shownStamps = 0; redraw(); return; }
    shownStamps = reduce || !renderer ? n : 0;
    redraw();
    const showingFront = Math.cos(rotY) > 0;
    if (showingFront) { target = nearest(rotY) + Math.PI; settling = true; velY = 0; }
    if (reduce || !renderer) { shownStamps = n; redraw(); return; }
    stampRun = { t: 0, count: n, next: 0, phase: "show" };
  }

  function loop(now) {
    raf = requestAnimationFrame(loop); const dt = Math.min((now - last) / 1000, 0.05); last = now; T += dt;
    if (document.hidden) return;
    if (renderer) {
      if (settling === "inertia") { rotY += velY; velY *= 0.93; if (Math.abs(velY) < 0.004) { target = nearest(rotY); settling = true; } }
      else if (settling === true) rotY += (target - rotY) * (reduce ? 1 : 0.12);
      if (!dragging) rotX += (0 - rotX) * 0.1;
      pulse *= 0.9;
      const idle = reduce ? 0 : 1;
      card.rotation.set(rotX + Math.sin(T * 0.8) * 0.04 * idle, rotY + Math.sin(T * 0.5) * 0.06 * idle, Math.sin(T * 0.6) * 0.015 * idle);
      card.position.y = Math.sin(T * 1.1) * 0.025 * idle;
      card.scale.setScalar(1 - pulse * 0.05);
      sheen.forEach((m) => (m.uniforms.uShift.value = 0.65 + Math.sin(card.rotation.y) * 0.6 + card.rotation.x * 0.8 + Math.sin(T * 0.35) * 0.15));
      if (stampRun) {
        stampRun.t += dt;
        if (stampRun.phase === "show" && stampRun.t > 0.8) { stampRun.phase = "drop"; stampRun.t = 0; }
        if (stampRun.phase === "drop" && stampRun.t >= stampRun.next * 1.3) {
          stampDrop(stampRun.next);
          stampRun.next += 1;
          if (stampRun.next >= stampRun.count) { stampRun.phase = "tail"; stampRun.t = 0; }
        }
        if (stampRun.phase === "tail" && stampRun.t > 2.2) {
          stampRun = null;
          target = nearest(rotY) + Math.PI; settling = true;
        }
      }
      runFx(cardFx, dt);
      renderer.render(scene, camera);
    }
    shelfCtl?.tick(dt);
  }
  raf = requestAnimationFrame(loop);

  // ---------- UI ----------
  $("#pp-colors").innerHTML = COLORS.map(([n, c], i) => `<button type="button" data-c="${i}" aria-label="${n}" aria-pressed="${i === state.color}" style="--c:${c}"></button>`).join("");
  $("#pp-colors").addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; state.color = +b.dataset.c; save(); root.querySelectorAll("#pp-colors button").forEach((x) => x.setAttribute("aria-pressed", x === b)); redraw(); if (data?.earned?.length) shelfCtl?.setEarned(data.earned, accent()); });
  $("#pp-flip").addEventListener("click", flip);
  $("#pp-stamps")?.addEventListener("click", () => startStampRun());

  function readSeen(key) {
    try { return JSON.parse(localStorage.getItem(SEEN_LS) || "{}")[key] || []; } catch { return []; }
  }
  function writeSeen(key, ids) {
    try {
      const all = JSON.parse(localStorage.getItem(SEEN_LS) || "{}");
      all[key] = ids;
      localStorage.setItem(SEEN_LS, JSON.stringify(all));
    } catch { /* ignore quota / private mode */ }
  }

  function renderTrophies() {
    const box = $("#pp-trophies");
    const earned = data?.earned || [];
    if (!box) return;
    box.hidden = false;
    const chips = $("#pp-trophy-chips");
    const desc = $("#pp-trophy-desc");
    const stampsBtn = $("#pp-stamps");
    if (stampsBtn) stampsBtn.hidden = eventStamps.length === 0;
    if (!earned.length) {
      if (chips) chips.innerHTML = "";
      if (desc) desc.textContent = "Trophies are earned only. None yet for this wallet.";
      shelfCtl?.setEarned([], accent());
      return;
    }
    selTrophy = Math.min(selTrophy, earned.length - 1);
    if (chips) {
      chips.innerHTML = earned.map((e, i) => `<button type="button" class="chip" data-trophy="${i}" aria-pressed="${i === selTrophy}">${esc(e.label)}</button>`).join("");
    }
    if (desc) desc.textContent = earned[selTrophy].desc;
    const stage = $("#pp-shelf");
    if (stage && !shelfCtl && !forceFlat) {
      shelfCtl = mountShelf(stage, { reduce, environment: scene?.environment });
    }
    shelfCtl?.setEarned(earned, accent());
    shelfCtl?.setSel(selTrophy);
  }

  $("#pp-trophy-chips")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-trophy]");
    if (!b || !data?.earned) return;
    selTrophy = +b.dataset.trophy;
    $("#pp-trophy-chips").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    const d = $("#pp-trophy-desc");
    if (d) d.textContent = data.earned[selTrophy].desc;
    shelfCtl?.setSel(selTrophy);
  });

  function playAwards() {
    const earned = data?.earned || [];
    renderTrophies();
    if (eventStampsOwner && eventStampsOwner === data?.address) startStampRun();
    else pendingStampRun = true;
    if (!earned.length || !shelfCtl) return;
    const key = data.name || data.address;
    const seen = readSeen(key);
    const fresh = earned.filter((e) => !seen.includes(e.id)).map((e) => e.id);
    if (fresh.length && !reduce) {
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => shelfCtl.reveal(fresh, accent()), 1200 + earned.length * 1300);
    }
    writeSeen(key, earned.map((e) => e.id));
  }

  const status = (html) => ($("#pp-status").innerHTML = html);
  const retryBtn = '<button type="button" class="pp-retry">Try again</button>';
  function showPicTip(kind) {
    const el = $("#pp-pic-tip");
    if (!el) return;
    if (!kind || kind === "ok") { el.innerHTML = ""; return; }
    const text = kind === "unsupported"
      ? "This picture link isn't supported, so you're seeing the SKR raven. Use a public https://, ipfs:// or ar:// image. If you own this name, edit your picture below."
      : kind === "broken"
        ? "The picture couldn't be loaded, so you're seeing the SKR raven. If you own this name, edit your picture below."
        : "No picture is set, so you're seeing the SKR raven. If you own this name, add one below with Edit this Passport.";
    el.innerHTML = `<p class="banner pp-pic-tip">${esc(text)}</p>`;
  }
  function friendlyFail(err) {
    const msg = String(err?.message || err || "");
    if (/too many requests|rate-limited|429/i.test(msg)) {
      status(`Solana is busy right now (rate limited). Wait a few seconds and try again. ${retryBtn}`);
      return;
    }
    status(`We couldn't read this from Solana just now. Please try again in a moment. ${retryBtn}`);
  }
  async function readDomain(name) {
    const res = await fetch(`/api/skr-domain?name=${encodeURIComponent(name)}`, { headers: { accept: "application/json" } });
    if (res.status === 429) throw new Error("rate-limited");
    if (!res.ok) throw new Error("unavailable");
    return res.json();
  }

  async function load(query) {
    const d = detectQuery(query);
    if (d.kind !== "wallet" && d.kind !== "skr") {
      status("That isn't a valid .skr name or wallet. Names use letters, numbers and hyphens, and can be up to 63 characters.");
      return;
    }
    status('<span class="spin"></span> Reading Solana…');
    try {
      let address = d.address, name = null, picture = data?.picture || opts.data?.picture, pictureStatus = opts.data?.pictureStatus;
      if (d.kind === "skr") {
        name = d.name.endsWith(".skr") ? d.name : `${d.name}.skr`;
        const resolved = await readDomain(name);
        if (resolved.status === "invalid") { status(esc(resolved.message || "That isn't a valid .skr name.")); return; }
        if (resolved.status === "error") throw new Error("unavailable");
        if (!resolved.owner) {
          status(`${esc(name)} isn't claimed yet. Look it up in SeekerScan, or claim it on <a href="https://alldomains.id" target="_blank" rel="noopener">AllDomains</a>.`);
          return;
        }
        address = resolved.owner;
        picture = resolved.picture || picture;
        pictureStatus = resolved.pictureStatus || (picture ? "ok" : "missing");
      }
      const [profile, w, rev] = await Promise.all([
        fetch(`/api/skr-profile?wallet=${encodeURIComponent(address)}`).then((r) => {
          if (r.status === 429) throw new Error("rate-limited");
          return r.ok ? r.json() : null;
        }).catch((e) => { if (/rate-limited/i.test(String(e?.message))) throw e; return null; }),
        getWallet(address).catch((e) => { if (/too many requests|429/i.test(String(e?.message))) throw new Error("rate-limited"); return null; }),
        name ? Promise.resolve(name) : reverseSkr(address),
      ]);
      if (!picture && rev) {
        try {
          const resolved = await readDomain(rev);
          picture = resolved.picture || picture;
          pictureStatus = resolved.pictureStatus || pictureStatus;
        } catch {
          // The wallet profile can still render without a picture record.
        }
      }
      data = { name: rev, address, sgt: profile?.sgt === "yes", liquid: profile?.liquid || 0, staked: profile?.staked || 0, yieldEarned: profile?.yieldEarned || 0, sol: w?.balances ? formatRaw(w.balances.lamports, 9, { maxFraction: 3 }) : (data?.sol || "—"), picture, pictureStatus };
      data.earned = earnedFor(data);
      eventStamps = [];
      shownStamps = 0;
      announcePassport();
      picImg = null;
      if (picture) applyPicture(picture);
      showPicTip(pictureStatus || (picture ? "ok" : (rev ? "missing" : "ok")));
      if (!locked) {
        state.last = rev || address; save();
        if ($("#pp-q")) $("#pp-q").value = state.last;
        const params = new URLSearchParams();
        params.set("q", state.last);
        if (new URLSearchParams(location.search).get("flat") === "1") params.set("flat", "1");
        if (new URLSearchParams(location.search).get("tutorial") === "1") params.set("tutorial", "1");
        history.replaceState(null, "", `/passport?${params.toString()}`);
      }
      target = nearest(rotY); settling = true;
      playAwards();
      const scan = locked ? "https://www.skr.site" : "";
      const activity = rev ? `${scan}/#/skr/${esc(rev)}` : `${scan}/#/w/${esc(address)}`;
      let extra = profile ? "" : " SKR staking numbers couldn't be read right now.";
      if (!(data.earned && data.earned.length)) {
        extra += " Trophies are earned only, so the shelf is empty for this wallet.";
      }
      status(locked
        ? `Read live from Solana just now.${extra}`
        : `Read live from Solana just now. <a href="${activity}">See their activity in SeekerScan</a> · <a href="https://solscan.io/account/${esc(address)}" target="_blank" rel="noopener">View on Solscan</a>${extra}`);
      document.dispatchEvent(new CustomEvent("pp:wallet", { detail: { address, name: rev } }));
    } catch (e) {
      friendlyFail(e);
    }
  }
  // Recent searches, shared with SeekerScan through the skr_saved_addresses cookie.
  const savedBox = locked ? null : $("#pp-saved");
  const drawSaved = () => { if (savedBox) savedBox.innerHTML = savedChipsHtml(readSaved(), "data-pp-q"); };
  const rememberPassport = (q) => {
    const d = detectQuery(q);
    if (d.kind === "wallet" || d.kind === "skr") { rememberSearch(d.kind === "skr" ? d.name : d.address); drawSaved(); }
  };
  drawSaved();
  savedBox?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-pp-q]");
    if (chip) {
      if ($("#pp-q")) $("#pp-q").value = chip.dataset.ppQ;
      rememberPassport(chip.dataset.ppQ);
      load(chip.dataset.ppQ);
      return;
    }
    if (e.target.closest("[data-saved-clear]")) { clearSaved(); drawSaved(); }
  });
  $("#pp-form")?.addEventListener("submit", (e) => { e.preventDefault(); $("#pp-q")?.blur(); const q = $("#pp-q").value.trim(); if (!locked) rememberPassport(q); load(q); });
  $("#pp-status")?.addEventListener("click", (e) => {
    const btn = e.target.closest?.(".pp-retry");
    if (!btn) return;
    const q = $("#pp-q")?.value.trim() || opts.query || opts.data?.name || opts.data?.address || "";
    if (q) load(q);
  });

  const start = locked ? (opts.query || opts.data?.name || opts.data?.address) : (new URLSearchParams(location.search).get("q") || state.last);
  Promise.race([Promise.all([new Promise((r) => { logo.onload = r; logo.onerror = r; }), loadCanvasFonts([[800, 60, "display"], [600, 20, "sans"], [500, 20, "mono"]])]), new Promise((r) => setTimeout(r, 2500))]).then(() => {
    redraw();
    if (locked && data) {
      // The server already read everything for this name, so don't ask Solana again from the browser.
      if (data.picture) applyPicture(data.picture);
      showPicTip(data.pictureStatus || (data.picture ? "ok" : "missing"));
      if (!data.earned) data.earned = earnedFor(data);
      announcePassport();
      target = nearest(rotY); settling = true;
      playAwards();
      status(`Read from Solana just now.${data.earned.length ? "" : " Trophies are earned only, so the shelf is empty for this wallet."}`);
    }
    else if (start) { if ($("#pp-q")) $("#pp-q").value = start; load(start); }
    else if (data) {
      const scan = locked ? "https://www.skr.site" : "";
      const activity = data.name ? `${scan}/#/skr/${esc(data.name)}` : `${scan}/#/w/${esc(data.address)}`;
      status(`<a href="${activity}">See their activity in SeekerScan</a> · <a href="https://solscan.io/account/${esc(data.address)}" target="_blank" rel="noopener">View on Solscan</a>`);
    }
  });

  function announcePassport() {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("skr:passport", { detail: { owner: data?.address || null, name: data?.name || null } }));
    // The Stamps section may have answered before this card finished loading.
    const last = window.__skrStampCount;
    if (last && data?.address && last.owner === data.address) {
      eventStamps = Array.isArray(last.stamps) ? last.stamps : [];
      shownStamps = eventStamps.length;
      const btn = $("#pp-stamps");
      if (btn) btn.hidden = eventStamps.length === 0;
      redraw();
      if (pendingStampRun) { pendingStampRun = false; if (eventStamps.length) startStampRun(); }
    }
  }
  const onStampCount = (e) => {
    const d = e.detail || {};
    if (!data?.address || d.owner !== data.address) return;
    eventStamps = Array.isArray(d.stamps) ? d.stamps : [];
    eventStampsOwner = d.owner;
    shownStamps = eventStamps.length;
    const btn = $("#pp-stamps");
    if (btn) btn.hidden = eventStamps.length === 0;
    redraw();
    if (pendingStampRun) { pendingStampRun = false; if (eventStamps.length) startStampRun(); }
  };
  window.addEventListener("skr:stampcount", onStampCount);

  return () => { window.removeEventListener("skr:stampcount", onStampCount); cancelAnimationFrame(raf); clearTimeout(revealTimer); ro.disconnect(); shelfCtl?.dispose(); renderer?.dispose(); };
}
