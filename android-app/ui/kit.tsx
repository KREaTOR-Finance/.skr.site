import React, { PropsWithChildren, useEffect, useState } from 'react'
import { ActivityIndicator, Animated, Linking, Pressable, StyleSheet, Text, TextInput, TextProps, View, ViewStyle } from 'react-native'
import { router } from 'expo-router'
import { cue, type Cue } from '@/lib/feedback'
import { C, F, SITE } from '@/lib/theme'

export function open(url: string) {
  Linking.openURL(url).catch(() => {})
}

export function T({ style, mono, bold, muted, size, color, ...p }: TextProps & { mono?: boolean; bold?: boolean; muted?: boolean; size?: number; color?: string }) {
  return (
    <Text
      {...p}
      style={[
        { color: color ?? (muted ? C.muted : C.text), fontFamily: mono ? (bold ? F.monoBold : F.mono) : bold ? F.sansBold : F.sans, fontSize: size ?? 15, lineHeight: (size ?? 15) * 1.45 },
        style,
      ]}
    />
  )
}

export function Display({ children, size = 28, style }: PropsWithChildren<{ size?: number; style?: any }>) {
  return <Text style={[{ color: C.text, fontFamily: F.display, fontSize: size, lineHeight: size * 1.15, letterSpacing: -0.3 }, style]}>{children}</Text>
}

export function H2({ children, right }: PropsWithChildren<{ right?: React.ReactNode }>) {
  return (
    <View style={s.h2row}>
      <Text style={s.h2}>{children}</Text>
      {right ? <View>{typeof right === 'string' ? <T mono muted size={11.5}>{right}</T> : right}</View> : null}
    </View>
  )
}

export function Panel({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[s.panel, style]}>{children}</View>
}

export function Acc({ v }: { v: 'exact' | 'estimated' | 'unavailable' }) {
  const color = v === 'exact' ? C.teal : v === 'estimated' ? C.warn : C.dim
  return (
    <View style={[s.acc, { borderColor: color + '66' }]}>
      <Text style={{ color, fontFamily: F.mono, fontSize: 9.5, letterSpacing: 0.4 }}>{v.toUpperCase()}</Text>
    </View>
  )
}

export function Tag({ text, color = C.warn }: { text: string; color?: string }) {
  return (
    <View style={[s.acc, { borderColor: color + '66' }]}>
      <Text style={{ color, fontFamily: F.mono, fontSize: 9.5 }}>{text}</Text>
    </View>
  )
}

export function Chip({ label, on, onPress, cue: c = 'tap' }: { label: string; on?: boolean; onPress?: () => void; cue?: Cue | null }) {
  return (
    <Pressable android_disableSound onPress={onPress ? () => { if (c) cue(c); onPress() } : undefined} accessibilityRole="button" accessibilityState={{ selected: !!on }} style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.7 }]}>
      <Text style={{ color: on ? C.bg : C.text, fontFamily: F.sansMed, fontSize: 13 }}>{label}</Text>
    </Pressable>
  )
}

export function Btn({ title, onPress, kind = 'primary', disabled, busy, style, cue: c = 'tap' }: { title: string; onPress?: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean; style?: ViewStyle; cue?: Cue | null }) {
  const bg = kind === 'primary' ? C.teal : 'transparent'
  const fg = kind === 'primary' ? C.bg : kind === 'danger' ? C.bad : C.text
  return (
    <Pressable
      accessibilityRole="button"
      android_disableSound
      disabled={disabled || busy}
      onPress={onPress ? () => { if (c) cue(c); onPress() } : undefined}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: kind === 'primary' ? C.teal : C.line, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: F.sansBold, fontSize: 15 }}>{title}</Text>}
    </Pressable>
  )
}

export function LinkText({ children, url, onPress, size = 13.5, style }: PropsWithChildren<{ url?: string; onPress?: () => void; size?: number; style?: TextProps['style'] }>) {
  return (
    <Text accessibilityRole="link" onPress={onPress || url ? () => { cue('tap'); if (onPress) onPress(); else if (url) open(url) } : undefined} style={[{ color: C.teal, fontFamily: F.sansMed, fontSize: size }, style]}>
      {children}
    </Text>
  )
}

export function SearchBar({ value, onChange, onSubmit, placeholder, busy }: { value: string; onChange: (v: string) => void; onSubmit: () => void; placeholder: string; busy?: boolean }) {
  return (
    <View style={s.search}>
      <TextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={C.dim}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        returnKeyType="search"
        style={s.input}
        accessibilityLabel={placeholder}
      />
      <Pressable android_disableSound onPress={() => { cue('tap'); onSubmit() }} disabled={busy} style={({ pressed }) => [s.go, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Search">
        {busy ? <ActivityIndicator color={C.bg} size="small" /> : <Text style={{ color: C.bg, fontFamily: F.sansBold, fontSize: 14 }}>Go</Text>}
      </Pressable>
    </View>
  )
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  const [a] = useState(() => new Animated.Value(0.35))
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 0.8, duration: 700, useNativeDriver: true }), Animated.timing(a, { toValue: 0.35, duration: 700, useNativeDriver: true })]))
    loop.start()
    return () => loop.stop()
  }, [a])
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading">
      <Animated.View style={[s.sk, { height: 34, width: '55%', opacity: a }]} />
      {Array.from({ length: lines }).map((_, i) => (
        <Animated.View key={i} style={[s.sk, { width: `${90 - i * 12}%`, opacity: a }]} />
      ))}
    </View>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  useEffect(() => {
    cue('error')
  }, [message])
  return (
    <Panel>
      <T>{message}</T>
      {onRetry ? <Btn title="Try again" kind="ghost" onPress={onRetry} style={{ marginTop: 12, alignSelf: 'flex-start' }} /> : null}
    </Panel>
  )
}

export function Note({ children }: PropsWithChildren) {
  return <T muted size={12.5} style={{ marginTop: 8 }}>{children}</T>
}

export function SafetyLine() {
  return (
    <T muted size={12} style={{ textAlign: 'center' }}>
      Browsing is read-only. Editing your own Passport asks your wallet to sign only the record updates you approve. It never moves funds or tokens, and there is no custody.
    </T>
  )
}

export function Footer() {
  return (
    <View style={s.foot}>
      <View style={s.footLinks}>
        <LinkText size={12.5} onPress={() => router.push('/safety')} style={s.footLink}>Safety</LinkText>
        <LinkText size={12.5} onPress={() => router.push('/privacy')} style={s.footLink}>Privacy</LinkText>
        <LinkText size={12.5} url={`${SITE}/support`} style={s.footLink}>Support</LinkText>
        <LinkText size={12.5} onPress={() => router.push('/terms')} style={s.footLink}>Terms</LinkText>
        <LinkText size={12.5} url={`${SITE}/quantum`} style={s.footLink}>Quantum</LinkText>
        {/* Settings is only reachable from here, so it stays. */}
        <LinkText size={12.5} onPress={() => router.push('/settings')} style={s.footLink}>Settings</LinkText>
      </View>
      <T muted size={10.5} style={{ textAlign: 'center' }}>Independent, not affiliated with Solana Foundation or Solana Mobile.</T>
    </View>
  )
}

export const s = StyleSheet.create({
  panel: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 },
  h2row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  h2: { color: C.text, fontFamily: F.displayBold, fontSize: 20 },
  acc: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, alignSelf: 'flex-start' },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8, marginBottom: 8, backgroundColor: C.panel2 },
  chipOn: { backgroundColor: C.teal, borderColor: C.teal },
  btn: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, paddingLeft: 14, marginBottom: 14 },
  input: { flex: 1, color: C.text, fontFamily: F.sans, fontSize: 15, paddingVertical: 12 },
  go: { backgroundColor: C.teal, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, margin: 5, minWidth: 52, alignItems: 'center' },
  sk: { height: 14, backgroundColor: '#1d2321', borderRadius: 8, marginBottom: 10 },
  foot: { paddingVertical: 12, gap: 4, borderTopWidth: 1, borderTopColor: C.line, marginTop: 8 },
  footLinks: { flexDirection: 'row', justifyContent: 'center', columnGap: 4, flexWrap: 'wrap' },
  footLink: { paddingHorizontal: 7, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
