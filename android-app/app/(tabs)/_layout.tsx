import { useEffect, useState } from 'react'
import { Tabs } from 'expo-router'
import { meetupsOn, onMeetupPref } from '@/lib/meetups/prefs'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { C, F } from '@/lib/theme'
import { cue } from '@/lib/feedback'

function Icon({ name, color }: { name: string; color: string }) {
  const p = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {name === 'meet' ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} strokeDasharray="3 2.4" />
          <Path d="M8.5 12.5l2.3 2.3 4.7-5" {...p} />
        </>
      ) : name === 'scan' ? (
        <>
          <Circle cx={11} cy={11} r={7} {...p} />
          <Path d="m20 20-3.5-3.5" {...p} />
        </>
      ) : (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={3} {...p} />
          <Circle cx={9} cy={12} r={2.5} {...p} />
          <Path d="M14 10h4M14 14h3" {...p} />
        </>
      )}
    </Svg>
  )
}

export default function TabsLayout() {
  const [meet, setMeet] = useState(meetupsOn())
  useEffect(() => onMeetupPref(() => setMeet(meetupsOn())), [])
  return (
    <Tabs
      screenListeners={{ tabPress: () => cue('tab') }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.teal,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: '#0d0f0e', borderTopColor: C.line, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: F.sansMed, fontSize: 12 },
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Passport', tabBarIcon: ({ color }) => <Icon name="pass" color={String(color)} /> }} />
      <Tabs.Screen name="meetups" options={{ title: 'Meetups', href: meet ? undefined : null, tabBarIcon: ({ color }) => <Icon name="meet" color={String(color)} /> }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarIcon: ({ color }) => <Icon name="scan" color={String(color)} /> }} />
    </Tabs>
  )
}
