// Passport card: real three.js 3D (same scene as the web) with earned stamps and a trophy shelf.
// If 3D can't start on this phone, it falls back to the same faces shown flat (tap to flip).
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, AppState, Image, Pressable, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { C } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { store } from '@/lib/store'
import { Chip, Skeleton, T } from '@/ui/kit'
import { Card3D, newCtl, nearest, type StampRun } from './passport3d/card3d'
import { TrophyShelf3D } from './passport3d/shelf3d'
import { FaceSnapshots, type FaceFiles } from './passport3d/snapshots'
import { earnedFor, type CardFacts, type Earned } from './passport3d/earned'

export type { CardFacts }
export const CARD_COLORS: [string, string][] = [['Teal', '#00c9a7'], ['Chrome', '#cfd3d6'], ['Violet', '#9b7bff'], ['Solar', '#ffb547'], ['Coral', '#ff6b6b'], ['Ice', '#5ab8ff']]

class GLBoundary extends React.Component<React.PropsWithChildren<{ onFail: () => void }>, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

const playedThisSession = new Set<string>()
let glBroken = false // once 3D fails on this phone, stay flat for the session

export function PassportCard({ d, color, flipSignal, replaySignal, active, onPicStatus }: { d: CardFacts; color: number; flipSignal: number; replaySignal: number; active: boolean; onPicStatus?: (s: 'ok' | 'broken' | 'none') => void }) {
  const { width } = useWindowDimensions()
  const w = Math.min(width - 32, 460)
  const stageH = Math.round(w * 0.74)
  const accent = CARD_COLORS[color]?.[1] ?? C.teal
  const earned = React.useMemo(() => earnedFor(d), [d])
  const [files, setFiles] = useState<FaceFiles | null>(null)
  const [mode, setMode] = useState<'3d' | 'flat'>(glBroken ? 'flat' : '3d')
  const [glReady, setGlReady] = useState(false)
  const [shelfOk, setShelfOk] = useState(!glBroken)
  const [flatBack, setFlatBack] = useState(false)
  const [run, setRun] = useState<StampRun | null>(null)
  const [reveal, setReveal] = useState<{ id: number; ids: string[] } | null>(null)
  const [sel, setSel] = useState(0)
  const [reduce, setReduce] = useState(false)
  const [appActive, setAppActive] = useState(true)
  const ctl = useRef(newCtl())
  const runId = useRef(0)

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {})
    const a = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    const b = AppState.addEventListener('change', (s) => setAppActive(s === 'active'))
    return () => {
      a.remove()
      b.remove()
    }
  }, [])

  useEffect(() => {
    setFiles(null)
    setSel(0)
    setFlatBack(false)
  }, [d.name, d.address])

  const fail = useCallback(() => {
    glBroken = true
    setMode('flat')
    setShelfOk(false)
  }, [])

  // If the GL view never comes up, fall back to flat after a few seconds.
  useEffect(() => {
    if (mode !== '3d' || glReady || !files) return
    const t = setTimeout(fail, 7000)
    return () => clearTimeout(t)
  }, [mode, glReady, files, fail])

  // First time this name is shown in this session: stamp it, then celebrate new trophies once ever.
  useEffect(() => {
    if (!files || (mode === '3d' && !glReady)) return
    const k = d.name || d.address
    if (playedThisSession.has(k)) return
    playedThisSession.add(k)
    if (mode === '3d' && earned.length) setRun({ id: ++runId.current, count: earned.length })
    store.seenTrophies(k).then((seen) => {
      const fresh = earned.filter((e) => !seen.includes(e.id)).map((e) => e.id)
      if (fresh.length) {
        setTimeout(() => setReveal({ id: Date.now(), ids: fresh }), mode === '3d' && !reduce ? 1200 + earned.length * 1300 : 300)
        store.setSeenTrophies(k, earned.map((e) => e.id))
      }
    })
  }, [files, glReady, mode, d.name, d.address, earned, reduce])

  useEffect(() => {
    if (replaySignal && mode === '3d' && earned.length) setRun({ id: ++runId.current, count: earned.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal])

  const flip = useCallback(() => {
    cue('flip')
    if (mode === 'flat') {
      setFlatBack((b) => !b)
      return
    }
    const c = ctl.current
    c.target = nearest(c.rotY) + Math.PI
    c.settling = true
    c.snapped = false
    c.velY = 0
  }, [mode])

  useEffect(() => {
    if (flipSignal) flip()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipSignal])

  useEffect(() => {
    if (files) onPicStatus?.(files.pic)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files?.key])

  const lastX = useRef(0)
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-8, 8])
    .failOffsetY([-14, 14])
    .onStart(() => {
      const c = ctl.current
      c.dragging = true
      c.settling = false
      lastX.current = 0
    })
    .onUpdate((e) => {
      const c = ctl.current
      const dx = e.translationX - lastX.current
      lastX.current = e.translationX
      c.rotY += dx * 0.012
      c.velY = dx * 0.012
      c.rotX = Math.max(-0.45, Math.min(0.45, e.translationY * 0.004))
    })
    .onEnd(() => {
      const c = ctl.current
      c.dragging = false
      c.settling = 'inertia'
      c.snapped = false
    })
  const tap = Gesture.Tap().runOnJS(true).onEnd(() => flip())
  const gesture = Gesture.Exclusive(pan, tap)
  const live = active && appActive

  return (
    <View>
      <View style={{ width: w, height: stageH, alignSelf: 'center' }} accessible accessibilityRole="image" accessibilityLabel={`Passport card for ${d.name}. Drag to spin, tap to flip.`} accessibilityHint="Double tap to flip the card">
        <FaceSnapshots d={d} accent={accent} earned={earned} onReady={setFiles} onFail={fail} />
        {!files ? (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 8 }}>
            <Skeleton lines={3} />
          </View>
        ) : mode === '3d' ? (
          <GestureDetector gesture={gesture}>
            <View style={{ flex: 1 }} collapsable={false}>
              <GLBoundary onFail={fail}>
                <Card3D
                  front={files.front}
                  backs={files.backs}
                  accent={accent}
                  ctl={ctl}
                  run={run}
                  reduce={reduce}
                  active={live}
                  onSnap={() => cue('snap')}
                  onImpact={() => cue('stamp')}
                  onRunDone={() => cue('flip')}
                  onReady={() => setGlReady(true)}
                  onFail={fail}
                />
              </GLBoundary>
            </View>
          </GestureDetector>
        ) : (
          <Pressable android_disableSound onPress={flip} style={{ flex: 1, justifyContent: 'center' }}>
            <Image source={{ uri: flatBack ? files.backs[files.backs.length - 1] : files.front }} style={{ width: w, height: w / 1.6 }} resizeMode="contain" />
          </Pressable>
        )}
      </View>
      {mode === 'flat' && files ? <T muted size={12} style={{ textAlign: 'center' }}>3D isn&apos;t available on this phone, so the card is shown flat. Tap it to flip.</T> : null}
      <Trophies earned={earned} accent={accent} sel={sel} setSel={setSel} reveal={reveal} reduce={reduce} active={live && !!files} use3d={shelfOk && mode === '3d'} onFail={() => setShelfOk(false)} />
    </View>
  )
}

function Trophies({ earned, accent, sel, setSel, reveal, reduce, active, use3d, onFail }: { earned: Earned[]; accent: string; sel: number; setSel: (i: number) => void; reveal: { id: number; ids: string[] } | null; reduce: boolean; active: boolean; use3d: boolean; onFail: () => void }) {
  if (!earned.length) {
    return <T muted size={13} style={{ marginVertical: 8 }}>Trophies are earned only. None yet for this wallet.</T>
  }
  const e = earned[Math.min(sel, earned.length - 1)]
  return (
    <View style={{ marginTop: 6, marginBottom: 8 }}>
      <T bold size={14}>Trophies · earned only</T>
      {use3d ? (
        <View style={{ height: 140 }} accessible accessibilityRole="image" accessibilityLabel={`Trophy shelf with ${earned.length} earned trophies`}>
          <GLBoundary onFail={onFail}>
            <TrophyShelf3D earned={earned} accent={accent} sel={sel} reveal={reveal} reduce={reduce} active={active} onReveal={() => cue('trophy')} onFail={onFail} />
          </GLBoundary>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
        {earned.map((t, i) => (
          <Chip key={t.id} label={t.label} on={i === sel} cue="toggle" onPress={() => setSel(i)} />
        ))}
      </View>
      <T muted size={12.5}>{e.desc}</T>
    </View>
  )
}
