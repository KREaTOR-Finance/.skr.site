// Shared three.js helpers ported from the web passport and the passport preview.
import * as THREE from 'three'

export interface Fx { t: number; dur: number; up: (dt: number, k: number) => void; end: () => void }

export function runFx(fx: Fx[], dt: number) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]
    f.t += dt
    const k = Math.min(f.t / f.dur, 1)
    f.up(dt, k)
    if (k >= 1) {
      f.end()
      fx.splice(i, 1)
    }
  }
}

let envAvailable = false

/**
 * Without an environment map, metal surfaces have nothing to reflect and render near-black.
 * Cap metalness so stamps, trophies and edges stay readable under plain lights.
 */
export function softenMetals(root: THREE.Object3D) {
  if (envAvailable) return
  root.traverse((o) => {
    const mats = (o as THREE.Mesh).material
    if (!mats) return
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      const sm = m as THREE.MeshStandardMaterial
      if (typeof sm.metalness === 'number' && sm.metalness > 0.35) {
        sm.metalness = 0.35
        sm.roughness = Math.max(sm.roughness, 0.4)
        sm.needsUpdate = true
      }
    }
  })
}

/**
 * The web uses a PMREM RoomEnvironment. On phones (expo-gl) its half-float render targets came out black
 * even where the extension is reported, so native uses plain lights instead: a sky/ground fill plus the key light.
 */
export function setupEnvironment(_gl: THREE.WebGLRenderer, scene: THREE.Scene): boolean {
  envAvailable = false
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1a2a26, 0.9))
  return false
}

export function particles(parent: THREE.Object3D, fx: Fx[], origin: THREE.Vector3, color: THREE.Color, n = 60) {
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(n * 3)
  const vel: THREE.Vector3[] = []
  for (let i = 0; i < n; i++) {
    pos.set([origin.x, origin.y, origin.z], i * 3)
    const a = Math.random() * 6.28
    const s = 0.6 + Math.random() * 1.4
    vel.push(new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.2) * 1.2))
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const m = new THREE.PointsMaterial({ color, size: 0.035, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  const p = new THREE.Points(g, m)
  parent.add(p)
  fx.push({
    t: 0,
    dur: 1.2,
    up: (dt, k) => {
      for (let i = 0; i < n; i++) {
        pos[i * 3] += vel[i].x * dt
        pos[i * 3 + 1] += vel[i].y * dt - k * dt * 0.6
        pos[i * 3 + 2] += vel[i].z * dt
      }
      g.attributes.position.needsUpdate = true
      m.opacity = 1 - k
    },
    end: () => {
      parent.remove(p)
      g.dispose()
      m.dispose()
    },
  })
}

export function makeTrophy(kind: 'cup' | 'swap' | 'coin' | 'gem', col: THREE.Color, coinTex?: THREE.Texture | null) {
  const g = new THREE.Group()
  const silver = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 1, roughness: 0.18 })
  const acc = new THREE.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.25, emissive: col, emissiveIntensity: 0.15 })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.08, 32), new THREE.MeshStandardMaterial({ color: 0x1b1e1d, metalness: 0.6, roughness: 0.4 }))
  base.position.y = -0.3
  g.add(base)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.008, 8, 48), acc)
  ring.rotation.x = Math.PI / 2
  ring.position.y = -0.26
  g.add(ring)
  if (kind === 'cup') {
    const pts = [[0, -0.26], [0.05, -0.26], [0.05, -0.2], [0.025, -0.12], [0.025, -0.04], [0.1, 0], [0.15, 0.08], [0.17, 0.22], [0.165, 0.24], [0, 0.24]].map((p) => new THREE.Vector2(p[0], p[1]))
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), silver))
    ;[-1, 1].forEach((s) => {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 10, 24, Math.PI), acc)
      h.position.set(s * 0.17, 0.13, 0)
      h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2
      g.add(h)
    })
  }
  if (kind === 'swap') {
    const a = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 16, 48), silver)
    a.position.set(-0.05, 0, 0)
    const b = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 16, 48), acc)
    b.position.set(0.05, 0, 0)
    b.rotation.y = Math.PI / 2
    g.add(a, b)
  }
  if (kind === 'coin') {
    const fm = new THREE.MeshStandardMaterial({ map: coinTex ?? null, color: coinTex ? 0xffffff : col, metalness: 0.4, roughness: 0.3 })
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 48), [silver, fm, fm])
    c.rotation.x = Math.PI / 2
    c.position.y = -0.02
    g.add(c)
  }
  if (kind === 'gem') {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: '#ff8a5b', metalness: 0.2, roughness: 0.1, emissive: '#ff5a2a', emissiveIntensity: 0.35, flatShading: true }))
    m.scale.y = 1.35
    m.position.y = -0.02
    g.add(m)
  }
  return g
}

/** Free every geometry, material and texture under an object (GPU memory). */
export function disposeDeep(o: THREE.Object3D) {
  o.traverse((c: any) => {
    c.geometry?.dispose?.()
    const mats = Array.isArray(c.material) ? c.material : c.material ? [c.material] : []
    mats.forEach((m: any) => {
      Object.values(m).forEach((v: any) => v?.isTexture && v.dispose())
      m.dispose?.()
    })
  })
}
