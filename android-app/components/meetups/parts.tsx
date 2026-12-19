// Host a meetup, native pieces: the 3D poster, countdown, spots ring, visa stamp, door QR and sign sheet.
// Same brand kit and feedback cues as the Passport.
import React, { useEffect, useMemo, useState } from 'react'
import { Image, Modal, Pressable, View, type ViewStyle } from 'react-native'
import Animated, { Easing, FlipInXUp, interpolate, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { LinearGradient } from 'expo-linear-gradient'
import Svg, { Circle, Defs, Path, Rect, Text as SvgText, TextPath } from 'react-native-svg'
import QRCode from 'qrcode'
import { C, F } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { Btn, T } from '@/ui/kit'
import { flyerUrl } from '@/lib/meetups/rules'
import { solAmount, type Prepared } from '@/lib/meetups/api'

export function fmtWhen(starts: number, ends?: number): string {
  if (!starts) return 'Pick a time'
  const d = new Date(starts * 1000)
  const day = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const t = (x: Date) => x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return ends ? `${day} · ${t(d)}–${t(new Date(ends * 1000))}` : `${day} · ${t(d)}`
}
export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

const ART = [
  ['#062b25', '#00c9a7', '#0a0a0a'],
  ['#1a1d1c', '#bebebe', '#0a0a0a'],
  ['#0b2230', '#3aa0ff', '#0a0a0a'],
  ['#2a1530', '#c86bff', '#0a0a0a'],
] as const
function artFor(seed: string) {
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return ART[h % ART.length]
}

/** A poster you can tilt with a finger; it sways a little on its own. */
export function Poster({ title, label, starts, ends, place, online, flyer, style }: { title: string; label: string; starts: number; ends?: number; place?: string; online?: boolean; flyer?: string; style?: ViewStyle }) {
  const rx = useSharedValue(0)
  const ry = useSharedValue(0)
  const sway = useSharedValue(0)
  useEffect(() => {
    sway.value = withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }), -1, true)
  }, [sway])
  const pan = Gesture.Pan()
    .onUpdate((e) => {
      ry.value = Math.max(-22, Math.min(22, e.translationX / 6))
      rx.value = Math.max(-18, Math.min(18, -e.translationY / 6))
    })
    .onEnd(() => {
      rx.value = withSpring(0, { damping: 9 })
      ry.value = withSpring(0, { damping: 9 })
    })
  const a = useAnimatedStyle(() => ({
    transform: [{ perspective: 900 }, { rotateX: `${rx.value + interpolate(sway.value, [0, 1], [2, -2])}deg` }, { rotateY: `${ry.value + interpolate(sway.value, [0, 1], [-4, 4])}deg` }],
  }))
  const shine = useAnimatedStyle(() => ({ opacity: 0.08 + Math.abs(ry.value) / 120, transform: [{ translateX: ry.value * 6 }] }))
  const art = artFor(title + label)
  const img = flyer ? flyerUrl(flyer) : null
  const d = starts ? new Date(starts * 1000) : null
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ aspectRatio: 0.78, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#2a2d2c', backgroundColor: art[0], elevation: 14 }, a, style]}>
        {img ? (
          <Image source={{ uri: img }} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' } as never} resizeMode="cover" />
        ) : (
          <LinearGradient colors={[art[0], art[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
            <Svg width="100%" height="100%" viewBox="0 0 100 128" preserveAspectRatio="xMidYMid slice">
              <Circle cx={78} cy={30} r={34} fill={art[1]} opacity={0.16} />
              <Circle cx={78} cy={30} r={20} fill="none" stroke={art[1]} strokeWidth={0.6} opacity={0.6} />
              <Path d="M-10 100 Q 30 70 60 92 T 120 80" stroke={art[1]} strokeWidth={0.8} fill="none" opacity={0.5} />
              <Path d="M-10 110 Q 40 86 70 104 T 120 96" stroke={art[1]} strokeWidth={0.5} fill="none" opacity={0.35} />
            </Svg>
          </LinearGradient>
        )}
        <LinearGradient colors={['transparent', 'rgba(10,10,10,0.92)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' }} />
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -40, bottom: -40, width: 80, left: '40%', backgroundColor: '#fff', transform: [{ rotate: '18deg' }] }, shine]} />
        {d ? (
          <View style={{ position: 'absolute', top: 16, left: 16, backgroundColor: 'rgba(10,10,10,0.75)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: '#2a2d2c' }}>
            <T mono size={11} color={C.teal}>{d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</T>
            <T style={{ fontFamily: F.display, fontSize: 26, lineHeight: 30 }}>{d.getDate()}</T>
          </View>
        ) : null}
        <View style={{ position: 'absolute', top: 16, right: 16, borderRadius: 99, borderWidth: 1, borderColor: C.teal, paddingHorizontal: 10, paddingVertical: 4 }}>
          <T mono size={11} color={C.teal}>{online ? 'ONLINE' : 'IN PERSON'}</T>
        </View>
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18 }}>
          <T mono size={12} color={C.teal}>{label}.skr presents</T>
          <T numberOfLines={3} style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 32, lineHeight: 36, color: '#fff', marginTop: 4 }}>{title || 'Your meetup'}</T>
          <T size={13.5} color={C.chrome} style={{ marginTop: 8 }}>{fmtWhen(starts, ends)}</T>
          {place ? <T size={13.5} muted numberOfLines={1}>{place}</T> : null}
        </View>
      </Animated.View>
    </GestureDetector>
  )
}

function Digit({ v }: { v: string }) {
  return (
    <Animated.View key={v} entering={FlipInXUp.duration(320)} style={{ backgroundColor: '#151817', borderRadius: 8, borderWidth: 1, borderColor: '#2a2d2c', width: 26, alignItems: 'center', paddingVertical: 6 }}>
      <T style={{ fontFamily: F.monoBold, fontSize: 20, color: '#e8e8e8' }}>{v}</T>
    </Animated.View>
  )
}
export function Countdown({ starts, ends }: { starts: number; ends: number }) {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), 1000)
    return () => clearInterval(t)
  }, [])
  if (now >= ends) return <Pill text="Ended" color={C.muted} />
  if (now >= starts) return <Pill text="● Live now" color={C.ok} />
  let s = Math.floor(starts - now)
  const dd = Math.floor(s / 86400)
  s -= dd * 86400
  const parts: [string, number][] = [['d', dd], ['h', Math.floor(s / 3600)], ['m', Math.floor((s % 3600) / 60)], ['s', s % 60]]
  const shown = dd > 0 ? parts.slice(0, 3) : parts.slice(1)
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }} accessibilityLabel="Time until it starts">
      {shown.map(([u, n]) => (
        <View key={u} style={{ alignItems: 'center', gap: 3 }}>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {String(n).padStart(2, '0').split('').map((c, i) => <Digit key={i + c} v={c} />)}
          </View>
          <T mono size={10} muted>{u.toUpperCase()}</T>
        </View>
      ))}
    </View>
  )
}
function Pill({ text, color }: { text: string; color: string }) {
  return (
    <View style={{ borderRadius: 99, borderWidth: 1, borderColor: color, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' }}>
      <T mono size={13} color={color}>{text}</T>
    </View>
  )
}

const ACircle = Animated.createAnimatedComponent(Circle)
export function SpotsRing({ left, cap, size = 84 }: { left: number; cap: number; size?: number }) {
  const r = size / 2 - 6
  const len = 2 * Math.PI * r
  const p = useSharedValue(0)
  useEffect(() => {
    p.value = withTiming(cap ? (cap - left) / cap : 0, { duration: 900, easing: Easing.out(Easing.cubic) })
  }, [left, cap, p])
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }))
  const low = left > 0 && left <= Math.max(3, cap * 0.1)
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${left} of ${cap} spots left`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#232726" strokeWidth={6} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={left === 0 ? C.bad : low ? C.warn : C.teal} strokeWidth={6} fill="none" strokeDasharray={`${len} ${len}`} strokeLinecap="round" rotation={-90} origin={`${size / 2}, ${size / 2}`} animatedProps={props} />
      </Svg>
      <T style={{ fontFamily: F.monoBold, fontSize: 22 }}>{left}</T>
      <T mono size={9.5} muted>{left === 0 ? 'FULL' : 'SPOTS LEFT'}</T>
    </View>
  )
}

/** The visa: an outline while you're registered, then it slams down in ink when you check in. */
export function VisaStamp({ state, title, entrant, when, size = 180 }: { state: 'pending' | 'inking' | 'inked'; title: string; entrant?: number | null; when: number; size?: number }) {
  const scale = useSharedValue(state === 'inking' ? 2.6 : 1)
  const op = useSharedValue(state === 'inking' ? 0 : 1)
  const shake = useSharedValue(0)
  useEffect(() => {
    if (state !== 'inking') return
    scale.value = 2.6
    op.value = 0
    op.value = withTiming(1, { duration: 160 })
    scale.value = withSequence(withTiming(0.92, { duration: 260, easing: Easing.in(Easing.quad) }), withSpring(1, { damping: 7, stiffness: 260 }))
    shake.value = withDelay(260, withSequence(withTiming(-5, { duration: 50 }), withTiming(5, { duration: 50 }), withTiming(-2, { duration: 50 }), withTiming(0, { duration: 50 })))
    const t = setTimeout(() => cue('stamp'), 250)
    return () => clearTimeout(t)
  }, [state, scale, op, shake])
  const a = useAnimatedStyle(() => ({ opacity: op.value, transform: [{ translateX: shake.value }, { scale: scale.value }, { rotate: '-10deg' }] }))
  const inked = state !== 'pending'
  const ink = inked ? C.teal : C.chrome
  const top = (title || 'Meetup').toUpperCase().slice(0, 22)
  const date = new Date(when * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()
  const c = size / 2
  return (
    <Animated.View style={[{ width: size, height: size, alignSelf: 'center' }, a]} accessibilityLabel={inked ? 'Checked in. Your stamp is inked.' : 'Registered. Your visa is waiting for check-in.'}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <Path id="arcTop" d={`M ${c - c * 0.68} ${c} A ${c * 0.68} ${c * 0.68} 0 0 1 ${c + c * 0.68} ${c}`} />
        </Defs>
        {inked ? <Circle cx={c} cy={c} r={c - 4} fill={ink} opacity={0.14} /> : null}
        <Circle cx={c} cy={c} r={c - 4} fill="none" stroke={ink} strokeWidth={4} strokeDasharray={inked ? undefined : '8 7'} />
        <Circle cx={c} cy={c} r={c - 14} fill="none" stroke={ink} strokeWidth={1.5} opacity={0.8} />
        <SvgText fill={ink} fontSize={size * 0.075} fontFamily={F.monoBold} letterSpacing={1.5}>
          <TextPath href="#arcTop" startOffset="50%" textAnchor="middle">{top}</TextPath>
        </SvgText>
        <SvgText x={c} y={c + size * 0.07} fill={ink} fontSize={size * 0.17} fontFamily={F.display} textAnchor="middle">{inked ? 'IN' : 'VISA'}</SvgText>
        <SvgText x={c} y={c + size * 0.2} fill={ink} fontSize={size * 0.065} fontFamily={F.mono} textAnchor="middle">{inked ? date : entrant ? `ENTRANT #${entrant}` : 'PENDING'}</SvgText>
        <SvgText x={c} y={c + size * 0.3} fill={ink} fontSize={size * 0.055} fontFamily={F.mono} textAnchor="middle" opacity={0.8}>{inked ? 'CHECKED IN · DEVNET' : 'CHECK IN AT THE DOOR'}</SvgText>
      </Svg>
    </Animated.View>
  )
}

/** A QR code drawn with SVG (no camera, no network). */
export function QrSvg({ value, size = 240 }: { value: string; size?: number }) {
  const path = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' })
    const n = qr.modules.size
    const data = qr.modules.data
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (data[y * n + x]) d += `M${x + 2} ${y + 2}h1v1h-1z`
    return { d, n: n + 4 }
  }, [value])
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${path.n} ${path.n}`} accessibilityLabel="Check-in QR code">
      <Rect x={0} y={0} width={path.n} height={path.n} fill="#ffffff" rx={1.5} />
      <Path d={path.d} fill="#0a0a0a" />
    </Svg>
  )
}

export function DevnetBadge() {
  return (
    <View style={{ alignSelf: 'flex-start', borderRadius: 99, backgroundColor: 'rgba(255,181,71,0.12)', borderWidth: 1, borderColor: C.warn, paddingHorizontal: 10, paddingVertical: 3 }}>
      <T mono size={11} color={C.warn}>DEVNET TEST · NOT REAL SOL</T>
    </View>
  )
}

/** What you're about to sign, in plain words, before the wallet opens. */
export function SignSheet({ open, title, prepared, busy, onSign, onClose }: { open: boolean; title: string; prepared: Prepared | null; busy: boolean; onSign: () => void; onClose: () => void }) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} onPress={busy ? undefined : onClose} />
      <View style={{ backgroundColor: C.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 30, borderTopWidth: 1, borderColor: C.line, gap: 10 }}>
        <View style={{ alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: '#333' }} />
        <T mono size={11} color={C.teal} style={{ letterSpacing: 1.6 }}>TRANSACTION</T>
        <T style={{ fontFamily: F.display, fontSize: 22 }}>{title}</T>
        {prepared ? (
          <>
            {prepared.summary.map((s) => <T key={s} muted size={13.5}>• {s}</T>)}
            <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T muted>Record deposit (rent)</T>
                <T mono>{solAmount(prepared.rentLamports)} devnet SOL</T>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T muted>Network fee</T>
                <T mono>{solAmount(prepared.feeLamports)} devnet SOL</T>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T>Total</T>
                <T mono bold>{solAmount(prepared.rentLamports + prepared.feeLamports)} devnet SOL</T>
              </View>
            </View>
            <T muted size={12}>Small fee: Solana keeps a small deposit, called rent, in the record&apos;s own account so the record can stay on the chain. It is not paid to SKR.site or to anyone else. The network fee is the small cost of writing it. This testing round uses free devnet test SOL, not real SOL.</T>
            <T muted size={12}>Checked on this phone: only the Solana Attestation Service, one record about your wallet. No transfers.</T>
          </>
        ) : null}
        <Btn title={busy ? 'Waiting for your wallet…' : 'Sign in wallet'} busy={busy} disabled={!prepared} onPress={onSign} cue="confirm" />
        <Btn kind="ghost" title="Cancel" disabled={busy} onPress={onClose} />
      </View>
    </Modal>
  )
}
