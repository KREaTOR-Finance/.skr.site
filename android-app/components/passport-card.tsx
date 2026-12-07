// The Passport card in real 3D: two faces on a perspective transform. Drag to spin, tap to flip.
// Built with Reanimated + Gesture Handler (both from the official Solana Mobile Expo template).
import React, { useEffect } from 'react'
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { C, F } from '@/lib/theme'
import { grouped } from '@/lib/format'

export const CARD_COLORS: [string, string][] = [['Teal', '#00c9a7'], ['Chrome', '#cfd3d6'], ['Violet', '#9b7bff'], ['Solar', '#ffb547'], ['Coral', '#ff6b6b'], ['Ice', '#5ab8ff']]
const raven = require('@/assets/images/raven.jpg')

export interface CardFacts {
  name: string
  address: string
  sgt: boolean
  liquid: number
  staked: number
  yieldEarned: number
  sol: string
  picture?: string
}

const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a)
const num = (n: number) => grouped(n, n >= 1000 ? 0 : 2)

function Chip({ text, accent }: { text: string; accent: string }) {
  return (
    <View style={{ borderWidth: 1, borderColor: accent + '99', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: 'rgba(255,255,255,0.06)' }}>
      <Text style={{ color: '#e8e8e8', fontFamily: F.mono, fontSize: 9.5, letterSpacing: 0.4 }}>{text}</Text>
    </View>
  )
}

function Front({ d, accent, w, h, onPicError, picOk }: { d: CardFacts; accent: string; w: number; h: number; onPicError: () => void; picOk: boolean }) {
  const chips = [d.sgt && 'SGT HOLDER', '.SKR HOLDER', d.staked > 0 && 'SKR STAKER'].filter(Boolean) as string[]
  const now = new Date()
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return (
    <View style={{ flex: 1, padding: w * 0.055, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 22, height: 16, borderRadius: 3, backgroundColor: accent, opacity: 0.85 }} />
        <Text style={{ color: '#9a9a9a', fontFamily: F.mono, fontSize: 10 }}>SEEKER PASSPORT · SKR.SITE</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Image source={d.picture && picOk ? { uri: d.picture } : raven} onError={onPicError} style={{ width: h * 0.34, height: h * 0.34, borderRadius: 12, borderWidth: 2, borderColor: accent }} accessibilityLabel="Passport picture" />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.45} style={{ color: '#f0f0f0', fontFamily: F.display, fontSize: 26 }}>{d.name}</Text>
          <Text style={{ color: '#b9b9b9', fontFamily: F.mono, fontSize: 12, marginTop: 4 }}>{short(d.address)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {chips.map((c) => <Chip key={c} text={c} accent={accent} />)}
      </View>
      <Text style={{ color: '#7d7d7d', fontFamily: F.mono, fontSize: 9.5 }}>READ FROM SOLANA · {date}</Text>
    </View>
  )
}

function Back({ d, accent, w }: { d: CardFacts; accent: string; w: number }) {
  const rows: [string, string][] = [['SKR liquid', num(d.liquid)], ['SKR staked', num(d.staked)], ['Yield earned', num(d.yieldEarned)], ['SOL', d.sol]]
  const nm = d.name.replace(/\.skr$/, '').toUpperCase().replace(/[^A-Z0-9]/g, '<')
  return (
    <View style={{ flex: 1, padding: w * 0.055, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: '#e8e8e8', fontFamily: F.display, fontSize: 18 }}>PASSPORT</Text>
        <Text style={{ color: accent, fontFamily: F.sansBold, fontSize: 14 }}>{d.name}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ width: '50%' }}>
            <Text style={{ color: '#9a9a9a', fontFamily: F.sansMed, fontSize: 10 }}>{k.toUpperCase()}</Text>
            <Text style={{ color: '#f0f0f0', fontFamily: F.monoBold, fontSize: 17 }}>{v}</Text>
          </View>
        ))}
      </View>
      <View>
        <Text style={{ color: '#8a8f8d', fontFamily: F.mono, fontSize: 10 }} numberOfLines={1}>{('P<SKR<' + nm + '<'.repeat(44)).slice(0, 40)}</Text>
        <Text style={{ color: '#8a8f8d', fontFamily: F.mono, fontSize: 10 }} numberOfLines={1}>{(d.address.slice(0, 20) + '<<SKR<<' + '<'.repeat(44)).slice(0, 40)}</Text>
      </View>
    </View>
  )
}

export function PassportCard({ d, color, flipSignal }: { d: CardFacts; color: number; flipSignal: number }) {
  const { width } = useWindowDimensions()
  const w = Math.min(width - 32, 420)
  const h = w * 0.63
  const accent = CARD_COLORS[color]?.[1] ?? C.teal
  const rotY = useSharedValue(0)
  const rotX = useSharedValue(0)
  const start = useSharedValue(0)
  const [picOk, setPicOk] = React.useState(true)
  useEffect(() => setPicOk(true), [d.picture])

  const settle = () => {
    'worklet'
    const target = Math.round(rotY.value / 180) * 180
    rotY.value = withSpring(target, { damping: 14, stiffness: 90 })
    rotX.value = withSpring(0)
  }
  const flip = () => {
    'worklet'
    const target = Math.round(rotY.value / 180) * 180 + 180
    rotY.value = withTiming(target, { duration: 650 })
  }
  useEffect(() => {
    if (flipSignal) flip()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flipSignal])

  const pan = Gesture.Pan()
    .minDistance(6)
    .onBegin(() => {
      start.value = rotY.value
    })
    .onUpdate((e) => {
      rotY.value = start.value + e.translationX * 0.6
      rotX.value = Math.max(-18, Math.min(18, -e.translationY * 0.12))
    })
    .onEnd(() => settle())
  const tap = Gesture.Tap().onEnd(() => flip())
  const gesture = Gesture.Exclusive(pan, tap)

  const frontStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateX: `${rotX.value}deg` }, { rotateY: `${rotY.value}deg` }] }))
  const backStyle = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateX: `${rotX.value}deg` }, { rotateY: `${rotY.value + 180}deg` }] }))
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(((rotY.value % 360) + 360) % 360, [0, 360], [-w, w]) }], opacity: 0.35 }))

  const face = (child: React.ReactNode, style: any) => (
    <Animated.View style={[st.face, { width: w, height: h, borderColor: accent + 'aa' }, style]}>
      <LinearGradient colors={['#1b2220', '#0e1110', '#151a19']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sheen]}>
        <LinearGradient colors={['transparent', accent + '55', 'rgba(255,255,255,0.25)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, width: w * 0.8 }} />
      </Animated.View>
      {child}
    </Animated.View>
  )

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width: w, height: h, alignSelf: 'center', marginVertical: 10 }} accessible accessibilityRole="image" accessibilityLabel={`Passport card for ${d.name}. Drag to spin, tap to flip.`}>
        {face(<Front d={d} accent={accent} w={w} h={h} picOk={picOk} onPicError={() => setPicOk(false)} />, frontStyle)}
        {face(<Back d={d} accent={accent} w={w} />, backStyle)}
      </View>
    </GestureDetector>
  )
}

const st = StyleSheet.create({
  face: { position: 'absolute', top: 0, left: 0, borderRadius: 18, borderWidth: 1.5, overflow: 'hidden', backfaceVisibility: 'hidden', backgroundColor: '#101312' },
})
