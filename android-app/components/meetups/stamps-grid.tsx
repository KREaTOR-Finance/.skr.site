// The Stamps grid on your Passport: event stamps, inked meetup stamps "by <name>.skr", and pending
// visas (outlined) for meetups you've registered for. Same data as the website's Stamps section.
import React, { useCallback, useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import Svg, { Circle, Text as SvgText } from 'react-native-svg'
import { router, useFocusEffect } from 'expo-router'
import { C, F } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { H2, Panel, T, open } from '@/ui/kit'
import { meetupsApi, onStampsChanged, type PassportStamp } from '@/lib/meetups/api'

function StampFace({ s, size = 96 }: { s: PassportStamp; size?: number }) {
  const c = size / 2
  const ink = s.pending ? C.chrome : s.ink || C.teal
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: s.pending ? '0deg' : '-8deg' }] }}>
      {!s.pending ? <Circle cx={c} cy={c} r={c - 3} fill={ink} opacity={0.12} /> : null}
      <Circle cx={c} cy={c} r={c - 3} fill="none" stroke={ink} strokeWidth={2.5} strokeDasharray={s.pending ? '6 5' : undefined} />
      <Circle cx={c} cy={c} r={c - 10} fill="none" stroke={ink} strokeWidth={1} opacity={0.7} />
      <SvgText x={c} y={c - 4} fill={ink} fontSize={13} fontFamily={F.display} textAnchor="middle">{s.stamp[0].toUpperCase()}</SvgText>
      <SvgText x={c} y={c + 12} fill={ink} fontSize={11} fontFamily={F.monoBold} textAnchor="middle">{s.stamp[1].toUpperCase()}</SvgText>
      <SvgText x={c} y={c + 27} fill={ink} fontSize={8.5} fontFamily={F.mono} textAnchor="middle">{s.pending ? 'PENDING' : String(s.year)}</SvgText>
    </Svg>
  )
}

export function StampsGrid({ wallet, title = 'Stamps' }: { wallet: string | null | undefined; title?: string }) {
  const [stamps, setStamps] = useState<PassportStamp[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    if (!wallet) return
    meetupsApi
      .stamps(wallet)
      .then((r) => {
        setStamps(r.stamps ?? [])
        setFailed(false)
      })
      .catch(() => setFailed(true))
  }, [wallet])
  useEffect(() => load(), [load])
  useEffect(() => onStampsChanged(load), [load])
  useFocusEffect(load)
  if (!wallet) return null
  const inked = stamps?.filter((s) => !s.pending).length ?? 0
  return (
    <Panel>
      <H2 right={stamps ? <T mono size={12} muted>{inked}</T> : null}>{title}</H2>
      {failed && !stamps ? <T muted size={13}>Stamps didn&apos;t load. Pull down to refresh.</T> : null}
      {stamps && !stamps.length ? <T muted size={13}>No stamps yet. Check in at an event to earn one.</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
        {(stamps ?? []).map((s, i) => (
          <Animated.View key={s.id} entering={ZoomIn.delay(i * 60).springify()} style={{ width: '31%' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${s.title}${s.pending ? ', pending' : ''}`}
              onPress={() => {
                cue('tap')
                if (s.url && s.url.startsWith('/m/')) router.push(s.url as never)
                else open(s.solscan)
              }}
              style={{ alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: C.panel2, borderWidth: 1, borderColor: s.pending ? '#2f3534' : C.line }}
            >
              <StampFace s={s} />
              <T size={11.5} numberOfLines={1} style={{ marginTop: 4, paddingHorizontal: 6 }}>{s.title}</T>
              <T mono size={9.5} muted numberOfLines={1}>{s.host ? `by ${s.host}${s.network === 'devnet' ? ' · devnet' : ''}` : s.detail}</T>
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </Panel>
  )
}
