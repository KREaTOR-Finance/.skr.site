// The 3D Passport card: the web's three.js scene (same geometry, materials, sheen shader, lights,
// camera and motion), rendered with expo-gl through @react-three/fiber/native.
import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber/native'
import * as THREE from 'three'
import { disposeDeep, particles, runFx, setupEnvironment, softenMetals, type Fx } from './fx'
import { H, STAMP_R, W, stampSpot } from './faces'

const CW = 1.6
const CH = 1.0

export interface CardCtl {
  rotY: number
  velY: number
  rotX: number
  target: number
  dragging: boolean
  settling: boolean | 'inertia'
  snapped: boolean
}
export const newCtl = (): CardCtl => ({ rotY: 0, velY: 0, rotX: 0, target: 0, dragging: false, settling: true, snapped: true })
export const nearest = (v: number) => Math.round(v / Math.PI) * Math.PI

export interface StampRun {
  id: number
  count: number
}

const SHEEN_V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const SHEEN_F =
  'uniform float uShift;uniform vec3 uColor;varying vec2 vUv;float sd(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}void main(){vec2 p=(vUv-.5)*vec2(1.6,1.);if(sd(p,vec2(.8,.5),.07)>0.)discard;float t=(vUv.x*.8+vUv.y*.6)-uShift;float b=exp(-pow(t*5.,2.))*.26+exp(-pow((t-.22)*13.,2.))*.13;vec3 c=mix(uColor,vec3(1.),.6);gl_FragColor=vec4(c*b,b);}'

function load(uri: string): Promise<THREE.Texture> {
  return new Promise((res, rej) =>
    new THREE.TextureLoader().load(
      uri,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 4
        res(t)
      },
      undefined,
      rej,
    ),
  )
}

function Scene({ front, backs, accent, ctl, run, reduce, onSnap, onImpact, onRunDone, onTexError }: {
  front: string
  backs: string[]
  accent: string
  ctl: React.MutableRefObject<CardCtl>
  run: StampRun | null
  reduce: boolean
  onSnap: () => void
  onImpact: (i: number) => void
  onRunDone: () => void
  onTexError: () => void
}) {
  const { camera, size } = useThree()
  const built = useMemo(() => {
    const card = new THREE.Group()
    const shape = new THREE.Shape()
    const r = 0.07
    const w = CW / 2
    const hh = CH / 2
    shape.moveTo(-w + r, -hh); shape.lineTo(w - r, -hh); shape.quadraticCurveTo(w, -hh, w, -hh + r); shape.lineTo(w, hh - r); shape.quadraticCurveTo(w, hh, w - r, hh); shape.lineTo(-w + r, hh); shape.quadraticCurveTo(-w, hh, -w, hh - r); shape.lineTo(-w, -hh + r); shape.quadraticCurveTo(-w, -hh, -w + r, -hh)
    const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false, curveSegments: 10 })
    eg.translate(0, 0, -0.011)
    const edgeMat = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.9, roughness: 0.25 })
    card.add(new THREE.Mesh(eg, edgeMat))
    softenMetals(card)
    const pg = new THREE.PlaneGeometry(CW, CH)
    const sheen: THREE.ShaderMaterial[] = []
    const faceMats: THREE.MeshPhysicalMaterial[] = []
    // The back face and its stamps live in a pivot turned 180°, so stamp positions use the texture's own x/y.
    const backPivot = new THREE.Group()
    backPivot.rotation.y = Math.PI
    card.add(backPivot)
    const face = (parent: THREE.Object3D) => {
      const m = new THREE.MeshPhysicalMaterial({ transparent: true, alphaTest: 0.5, roughness: 0.38, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.15, color: 0x111111 })
      const mesh = new THREE.Mesh(pg, m)
      mesh.position.z = 0.0115
      parent.add(mesh)
      const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uShift: { value: 0 }, uColor: { value: new THREE.Color(accent) } }, vertexShader: SHEEN_V, fragmentShader: SHEEN_F })
      const s = new THREE.Mesh(pg, sm)
      s.position.z = 0.0125
      parent.add(s)
      sheen.push(sm)
      faceMats.push(m)
    }
    face(card)
    face(backPivot)
    return { card, edgeMat, sheen, front: faceMats[0], back: faceMats[1], backPivot }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const texs = useRef<{ front?: THREE.Texture; backs: THREE.Texture[] }>({ backs: [] })
  const fx = useRef<Fx[]>([])
  const T = useRef(0)
  const pulse = useRef(0)
  const runState = useRef<{ t: number; count: number; next: number; phase: 'show' | 'drop' | 'tail' } | null>(null)

  // Textures: load all, then swap in (old ones are freed).
  useEffect(() => {
    let dead = false
    Promise.all([load(front), ...backs.map(load)])
      .then(([f, ...b]) => {
        if (dead) {
          ;[f, ...b].forEach((t) => t.dispose())
          return
        }
        const old = texs.current
        texs.current = { front: f, backs: b }
        built.front.map = f
        built.front.color.set(0xffffff)
        built.front.needsUpdate = true
        built.back.map = runState.current ? b[0] : b[b.length - 1]
        built.back.color.set(0xffffff)
        built.back.needsUpdate = true
        old.front?.dispose()
        old.backs.forEach((t) => t.dispose())
      })
      .catch(() => !dead && onTexError())
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front, backs.join('|')])

  useEffect(() => {
    built.edgeMat.color.set(accent)
    built.sheen.forEach((m) => m.uniforms.uColor.value.set(accent))
  }, [accent, built])

  // Camera distance so the whole card fits, as on the web.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 32
    cam.aspect = size.width / Math.max(1, size.height)
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(16))
    cam.position.set(0, 0, Math.max(1.18 / k, 1.74 / (k * cam.aspect)))
    cam.updateProjectionMatrix()
  }, [camera, size])

  // Start a stamp run: show the back, then drop each stamp.
  useEffect(() => {
    if (!run || run.count <= 0) return
    const b = texs.current.backs
    if (reduce) {
      if (b.length) built.back.map = b[b.length - 1]
      onRunDone()
      return
    }
    if (b.length) {
      built.back.map = b[0]
      built.back.needsUpdate = true
    }
    const c = ctl.current
    const showingFront = Math.cos(c.rotY) > 0
    if (showingFront) {
      c.target = nearest(c.rotY) + Math.PI
      c.settling = true
      c.snapped = false
      c.velY = 0
    }
    runState.current = { t: 0, count: Math.min(run.count, 4), next: 0, phase: 'show' }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.id])

  useEffect(
    () => () => {
      fx.current.forEach((f) => f.end())
      fx.current = []
      disposeDeep(built.card)
      texs.current.front?.dispose()
      texs.current.backs.forEach((t) => t.dispose())
    },
    [built],
  )

  function stampDrop(i: number) {
    const p = stampSpot(i)
    const lx = (p.x / W - 0.5) * CW
    const ly = (0.5 - p.y / H) * CH
    const col = new THREE.Color(accent)
    const st = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a504d, metalness: 0.8, roughness: 0.3 })
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.28, 24), mat)
    handle.rotation.x = Math.PI / 2
    handle.position.z = 0.2
    st.add(handle)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), mat)
    knob.position.z = 0.36
    st.add(knob)
    const footR = (STAMP_R / W) * CW * 1.05
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(footR, footR, 0.06, 40), new THREE.MeshStandardMaterial({ color: col, metalness: 0.4, roughness: 0.35, emissive: col, emissiveIntensity: 0.3 }))
    foot.rotation.x = Math.PI / 2
    foot.position.z = 0.03
    st.add(foot)
    softenMetals(st)
    built.backPivot.add(st)
    st.position.set(lx, ly, 1.6)
    let hit = false
    fx.current.push({
      t: 0,
      dur: 1.25,
      up: (_dt, k) => {
        st.position.z = k < 0.45 ? THREE.MathUtils.lerp(1.6, 0.024, (k / 0.45) ** 2) : k < 0.7 ? 0.024 : THREE.MathUtils.lerp(0.024, 1.8, ((k - 0.7) / 0.3) ** 1.5)
        st.rotation.z = (1 - Math.min(k / 0.45, 1)) * 1.2
        st.scale.setScalar(k > 0.85 ? Math.max(0.01, 1 - (k - 0.85) / 0.15) : 1)
        if (!hit && k >= 0.45) {
          hit = true
          pulse.current = 1
          const b = texs.current.backs
          if (b[i + 1]) {
            built.back.map = b[i + 1]
            built.back.needsUpdate = true
          }
          onImpact(i)
          const ring = new THREE.Mesh(new THREE.RingGeometry(footR * 0.9, footR * 1.1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }))
          ring.position.set(lx, ly, 0.02)
          built.backPivot.add(ring)
          fx.current.push({ t: 0, dur: 0.7, up: (_d, kk) => { ring.scale.setScalar(1 + kk * 3); (ring.material as THREE.MeshBasicMaterial).opacity = 1 - kk }, end: () => { built.backPivot.remove(ring); ring.geometry.dispose(); (ring.material as THREE.Material).dispose() } })
          particles(built.backPivot, fx.current, new THREE.Vector3(lx, ly, 0.05), col)
        }
      },
      end: () => {
        built.backPivot.remove(st)
        disposeDeep(st)
      },
    })
  }

  useFrame((_s, delta) => {
    const dt = Math.min(delta, 0.05)
    T.current += dt
    const c = ctl.current
    // Tuned per 60 Hz frame like the web; scaled by dt so 90/120 Hz screens spin at the same speed.
    const f = dt * 60
    if (c.settling === 'inertia') {
      c.rotY += c.velY * f
      c.velY *= Math.pow(0.93, f)
      if (Math.abs(c.velY) < 0.004) {
        c.target = nearest(c.rotY)
        c.settling = true
      }
    } else if (c.settling === true) {
      c.rotY += (c.target - c.rotY) * (reduce ? 1 : 1 - Math.pow(0.88, f))
      if (!c.snapped && Math.abs(c.target - c.rotY) < 0.02) {
        c.snapped = true
        onSnap()
      }
    }
    if (!c.dragging) c.rotX += (0 - c.rotX) * (1 - Math.pow(0.9, f))
    pulse.current *= Math.pow(0.9, f)
    const idle = reduce ? 0 : 1
    const t = T.current
    built.card.rotation.set(c.rotX + Math.sin(t * 0.8) * 0.04 * idle, c.rotY + Math.sin(t * 0.5) * 0.06 * idle, Math.sin(t * 0.6) * 0.015 * idle)
    built.card.position.y = Math.sin(t * 1.1) * 0.025 * idle
    built.card.scale.setScalar(1 - pulse.current * 0.05)
    built.sheen.forEach((m) => (m.uniforms.uShift.value = 0.65 + Math.sin(built.card.rotation.y) * 0.6 + built.card.rotation.x * 0.8 + Math.sin(t * 0.35) * 0.15))

    const r = runState.current
    if (r) {
      r.t += dt
      if (r.phase === 'show' && r.t > 0.8) {
        r.phase = 'drop'
        r.t = 0
      }
      if (r.phase === 'drop' && r.t >= r.next * 1.3) {
        stampDrop(r.next)
        r.next += 1
        if (r.next >= r.count) {
          r.phase = 'tail'
          r.t = 0
        }
      }
      if (r.phase === 'tail' && r.t > 2.2) {
        runState.current = null
        c.target = nearest(c.rotY) + Math.PI
        c.settling = true
        c.snapped = false
        onRunDone()
      }
    }
    runFx(fx.current, dt)
  })

  return <primitive object={built.card} dispose={null} />
}

export function Card3D(props: {
  front: string
  backs: string[]
  accent: string
  ctl: React.MutableRefObject<CardCtl>
  run: StampRun | null
  reduce: boolean
  active: boolean
  onSnap: () => void
  onImpact: (i: number) => void
  onRunDone: () => void
  onReady: () => void
  onFail: () => void
}) {
  const { active, onReady, onFail, ...rest } = props
  return (
    <Canvas
      style={{ flex: 1 }}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: 32, near: 0.1, far: 50, position: [0, 0, 3.6] }}
      onCreated={({ gl, scene }) => {
        try {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
          gl.outputColorSpace = THREE.SRGBColorSpace
          gl.setClearColor(0x000000, 0)
          const env = setupEnvironment(gl, scene)
          const key = new THREE.DirectionalLight(0xffffff, 1.4)
          key.position.set(2, 3, 4)
          scene.add(key)
          scene.add(new THREE.AmbientLight(0xffffff, env ? 0.25 : 1.1))
          softenMetals(scene)
          onReady()
        } catch {
          onFail()
        }
      }}
    >
      <Scene {...rest} onTexError={onFail} />
    </Canvas>
  )
}
