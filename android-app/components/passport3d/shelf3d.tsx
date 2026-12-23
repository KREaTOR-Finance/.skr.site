// 3D trophy shelf (from the passport preview): only trophies this wallet has earned.
import React, { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber/native'
import * as THREE from 'three'
import { disposeDeep, makeTrophy, particles, runFx, setupEnvironment, softenMetals, type Fx } from './fx'
import type { Earned } from './earned'

const raven = require('@/assets/images/raven-s.jpg')

function Shelf({ earned, accent, sel, reveal, reduce, onReveal }: { earned: Earned[]; accent: string; sel: number; reveal: { id: number; ids: string[] } | null; reduce: boolean; onReveal: (e: Earned) => void }) {
  const { camera, size } = useThree()
  const coin = useRef<THREE.Texture | null>(null)
  const fx = useRef<Fx[]>([])
  const T = useRef(0)
  const queue = useRef<{ t: number; items: number[] }>({ t: 0, items: [] })
  const busy = useRef(new Set<number>())
  const built = useMemo(() => {
    const root = new THREE.Group()
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.05, 0.5), new THREE.MeshStandardMaterial({ color: 0x202322, metalness: 0.7, roughness: 0.35 }))
    shelf.position.y = -0.37
    root.add(shelf)
    const glowMat = new THREE.MeshBasicMaterial({ color: accent })
    const glow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.008, 0.01), glowMat)
    glow.position.set(0, -0.345, 0.25)
    root.add(glow)
    return { root, glowMat, items: [] as THREE.Group[] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // (Re)build the trophies when the earned list changes.
  const ids = earned.map((e) => e.id).join(',')
  useEffect(() => {
    built.items.forEach((m) => {
      built.root.remove(m)
      disposeDeep(m)
    })
    built.items = earned.map((e, i) => {
      const m = makeTrophy(e.kind, new THREE.Color(accent), e.kind === 'coin' ? coin.current : null)
      softenMetals(m)
      m.position.x = (i - (earned.length - 1) / 2) * 0.66
      built.root.add(m)
      return m
    })
    if (earned.some((e) => e.kind === 'coin') && !coin.current) {
      new THREE.TextureLoader().load(raven, (t) => {
        t.colorSpace = THREE.SRGBColorSpace
        coin.current = t
        built.items.forEach((m, i) => {
          if (earned[i]?.kind !== 'coin') return
          m.traverse((c: any) => {
            if (Array.isArray(c.material)) {
              c.material.slice(1).forEach((mm: THREE.MeshStandardMaterial) => {
                mm.map = t
                mm.color.set(0xffffff)
                mm.needsUpdate = true
              })
            }
          })
        })
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  useEffect(() => {
    built.glowMat.color.set(accent)
  }, [accent, built])

  useEffect(() => {
    if (!reveal) return
    const idx = reveal.ids.map((id) => earned.findIndex((e) => e.id === id)).filter((i) => i >= 0)
    idx.forEach((i) => built.items[i]?.scale.setScalar(0.01))
    queue.current = { t: 0, items: idx }
    busy.current = new Set(idx)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.id])

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 30
    cam.aspect = size.width / Math.max(1, size.height)
    cam.position.set(0, 0.3, Math.max(3.2, 1.5 / Math.tan(THREE.MathUtils.degToRad(15)) / cam.aspect))
    cam.lookAt(0, -0.08, 0)
    cam.updateProjectionMatrix()
  }, [camera, size])

  useEffect(
    () => () => {
      fx.current.forEach((f) => f.end())
      disposeDeep(built.root)
      coin.current?.dispose()
    },
    [built],
  )

  useFrame((_s, delta) => {
    const dt = Math.min(delta, 0.05)
    T.current += dt
    const q = queue.current
    if (q.items.length) {
      q.t += dt
      if (q.t > 0.35) {
        q.t = 0
        const i = q.items.shift()!
        const m = built.items[i]
        if (m && earned[i]) {
          onReveal(earned[i])
          const start = T.current
          fx.current.push({
            t: 0,
            dur: reduce ? 0.2 : 0.9,
            up: (_d, k) => {
              const e = 1 - (1 - k) ** 3
              m.scale.setScalar(0.01 + e * 1.1)
              if (!reduce) m.rotation.y = start + (1 - e) * 12
            },
            end: () => {
              busy.current.delete(i)
            },
          })
          if (!reduce) particles(built.root, fx.current, new THREE.Vector3(m.position.x, 0, 0.2), new THREE.Color(accent), 50)
        }
      }
    }
    built.items.forEach((m, i) => {
      if (busy.current.has(i)) return
      m.rotation.y = (reduce ? 0 : T.current * 0.6) + i
      const s = i === sel ? 1.15 : 0.9
      m.scale.setScalar(m.scale.x + (s - m.scale.x) * (1 - Math.pow(0.85, dt * 60)))
      m.position.y = i === sel ? Math.sin(T.current * 2) * 0.03 + 0.03 : 0
    })
    runFx(fx.current, dt)
  })

  return <primitive object={built.root} dispose={null} />
}

export function TrophyShelf3D(props: { earned: Earned[]; accent: string; sel: number; reveal: { id: number; ids: string[] } | null; reduce: boolean; active: boolean; onReveal: (e: Earned) => void; onFail: () => void }) {
  const { active, onFail, ...rest } = props
  return (
    <Canvas
      style={{ flex: 1 }}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, alpha: true }}
      camera={{ fov: 30, near: 0.1, far: 20, position: [0, 0.3, 3.4] }}
      onCreated={({ gl, scene }) => {
        try {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.outputColorSpace = THREE.SRGBColorSpace
          gl.setClearColor(0x000000, 0)
          const env = setupEnvironment(gl, scene)
          scene.add(new THREE.AmbientLight(0xffffff, env ? 0.4 : 1.2))
          const dl = new THREE.DirectionalLight(0xffffff, 1.3)
          dl.position.set(1, 2, 3)
          scene.add(dl)
        } catch {
          onFail()
        }
      }}
    >
      <Shelf {...rest} />
    </Canvas>
  )
}
