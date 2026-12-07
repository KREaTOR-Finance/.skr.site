// Shared three.js helpers for the web Passport stamp drop and trophy shelf (same meshes as the native app).
import * as THREE from "three";

export function runFx(fx, dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.t += dt;
    const k = Math.min(f.t / f.dur, 1);
    f.up(dt, k);
    if (k >= 1) {
      f.end();
      fx.splice(i, 1);
    }
  }
}

export function disposeDeep(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    mats.forEach((m) => {
      if (m.map) m.map.dispose();
      m.dispose?.();
    });
  });
}

export function particles(parent, fx, origin, color, n = 60) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = origin.x;
    pos[i * 3 + 1] = origin.y;
    pos[i * 3 + 2] = origin.z;
    vel.push(new THREE.Vector3((Math.random() - 0.5) * 1.2, Math.random() * 0.9 + 0.15, (Math.random() - 0.5) * 1.2));
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size: 0.035, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const p = new THREE.Points(g, m);
  parent.add(p);
  fx.push({
    t: 0,
    dur: 1.2,
    up: (_dt, k) => {
      for (let i = 0; i < n; i++) {
        pos[i * 3] += vel[i].x * _dt;
        pos[i * 3 + 1] += vel[i].y * _dt - k * _dt * 0.6;
        pos[i * 3 + 2] += vel[i].z * _dt;
      }
      g.attributes.position.needsUpdate = true;
      m.opacity = 1 - k;
    },
    end: () => {
      parent.remove(p);
      g.dispose();
      m.dispose();
    },
  });
}

export function makeTrophy(kind, col, coinTex) {
  const g = new THREE.Group();
  const silver = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 1, roughness: 0.18 });
  const acc = new THREE.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.25, emissive: col, emissiveIntensity: 0.15 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.08, 32), new THREE.MeshStandardMaterial({ color: 0x1b1e1d, metalness: 0.6, roughness: 0.4 }));
  base.position.y = -0.3;
  g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.008, 8, 48), acc);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.26;
  g.add(ring);
  if (kind === "cup") {
    const pts = [[0, -0.26], [0.05, -0.26], [0.05, -0.2], [0.025, -0.12], [0.025, -0.04], [0.1, 0], [0.15, 0.08], [0.17, 0.22], [0.165, 0.24], [0, 0.24]].map((p) => new THREE.Vector2(p[0], p[1]));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), silver));
    ;[-1, 1].forEach((s) => {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 10, 24, Math.PI), acc);
      h.position.set(s * 0.17, 0.13, 0);
      h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(h);
    });
  }
  if (kind === "swap") {
    const a = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 16, 48), silver);
    a.position.set(-0.05, 0, 0);
    const b = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 16, 48), acc);
    b.position.set(0.05, 0, 0);
    b.rotation.y = Math.PI / 2;
    g.add(a, b);
  }
  if (kind === "coin") {
    const fm = new THREE.MeshStandardMaterial({ map: coinTex ?? null, color: coinTex ? 0xffffff : col, metalness: 0.4, roughness: 0.3 });
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 48), [silver, fm, fm]);
    c.rotation.x = Math.PI / 2;
    c.position.y = -0.02;
    g.add(c);
  }
  if (kind === "gem") {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: "#ff8a5b", metalness: 0.2, roughness: 0.1, emissive: "#ff5a2a", emissiveIntensity: 0.35, flatShading: true }));
    m.scale.y = 1.35;
    m.position.y = -0.02;
    g.add(m);
  }
  return g;
}

export function mountShelf(stage, opts) {
  const reduce = opts.reduce;
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { renderer = null; }
  if (!renderer) return { setEarned() {}, setSel() {}, reveal() {}, dispose() {}, tick() {} };

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  stage.appendChild(renderer.domElement);
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "Trophy shelf, earned only from on-chain facts");

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  const dl = new THREE.DirectionalLight(0xffffff, 1.3);
  dl.position.set(1, 2, 3);
  scene.add(dl);
  if (opts.environment) scene.environment = opts.environment;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const root = new THREE.Group();
  scene.add(root);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: 0x202322, metalness: 0.7, roughness: 0.35 }));
  shelf.position.y = -0.37;
  root.add(shelf);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x00c9a7 });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.008, 0.01), glowMat);
  glow.position.set(0, -0.345, 0.25);
  root.add(glow);

  const fx = [];
  let items = [];
  let earned = [];
  let sel = 0;
  let T = 0;
  const busy = new Set();
  const queue = { t: 0, items: [] };
  let coinTex = null;
  let active = true;

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0.3, Math.max(3.2, 1.5 / Math.tan(THREE.MathUtils.degToRad(15)) / camera.aspect));
    camera.lookAt(0, -0.08, 0);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(fit);
  ro.observe(stage);
  fit();

  function loadCoin(onReady) {
    if (coinTex) { onReady(coinTex); return; }
    new THREE.TextureLoader().load("/brand/raven-s.jpg", (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      coinTex = t;
      onReady(t);
    });
  }

  function rebuild(list, accent) {
    items.forEach((m) => { root.remove(m); disposeDeep(m); });
    items = [];
    earned = list.slice();
    glowMat.color.set(accent);
    items = earned.map((e, i) => {
      const m = makeTrophy(e.kind, new THREE.Color(accent), e.kind === "coin" ? coinTex : null);
      m.position.x = (i - (earned.length - 1) / 2) * 0.66;
      root.add(m);
      return m;
    });
    if (earned.some((e) => e.kind === "coin") && !coinTex) {
      loadCoin((t) => {
        items.forEach((m, i) => {
          if (earned[i]?.kind !== "coin") return;
          m.traverse((c) => {
            if (Array.isArray(c.material)) {
              c.material.slice(1).forEach((mm) => { mm.map = t; mm.color.set(0xffffff); mm.needsUpdate = true; });
            }
          });
        });
      });
    }
  }

  return {
    setEarned(list, accent) { rebuild(list, accent); },
    setSel(i) { sel = i; },
    setActive(v) { active = v; },
    reveal(ids, accent, onReveal) {
      glowMat.color.set(accent);
      const idx = ids.map((id) => earned.findIndex((e) => e.id === id)).filter((i) => i >= 0);
      idx.forEach((i) => items[i]?.scale.setScalar(0.01));
      queue.t = 0;
      queue.items = idx;
      busy.clear();
      idx.forEach((i) => busy.add(i));
      this._onReveal = onReveal;
    },
    tick(dt) {
      if (!active || document.hidden) return;
      T += dt;
      if (queue.items.length) {
        queue.t += dt;
        if (queue.t > 0.35) {
          queue.t = 0;
          const i = queue.items.shift();
          const m = items[i];
          if (m && earned[i]) {
            this._onReveal?.(earned[i]);
            const start = T;
            fx.push({
              t: 0,
              dur: reduce ? 0.2 : 0.9,
              up: (_d, k) => {
                const e = 1 - (1 - k) ** 3;
                m.scale.setScalar(0.01 + e * 1.1);
                if (!reduce) m.rotation.y = start + (1 - e) * 12;
              },
              end: () => { busy.delete(i); },
            });
            if (!reduce) particles(root, fx, new THREE.Vector3(m.position.x, 0, 0.2), glowMat.color, 50);
          }
        }
      }
      items.forEach((m, i) => {
        if (busy.has(i)) return;
        m.rotation.y = (reduce ? 0 : T * 0.6) + i;
        const s = i === sel ? 1.15 : 0.9;
        m.scale.setScalar(m.scale.x + (s - m.scale.x) * 0.15);
        m.position.y = i === sel ? Math.sin(T * 2) * 0.03 + 0.03 : 0;
      });
      runFx(fx, dt);
      fit();
      renderer.render(scene, camera);
    },
    dispose() {
      ro.disconnect();
      fx.forEach((f) => f.end());
      disposeDeep(root);
      coinTex?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
