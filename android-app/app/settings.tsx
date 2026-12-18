import React, { useEffect, useState } from 'react'
import { ScrollView, Switch, View } from 'react-native'
import { C } from '@/lib/theme'
import { feedbackPrefs, onFeedbackPrefs, setFeedbackPref } from '@/lib/feedback'
import { systemFeedbackState } from '../modules/skr-feedback'
import { Display, Panel, T } from '@/ui/kit'
import { MEETUPS_BUILD, SITE } from '@/lib/theme'
import { meetupsOn, onMeetupPref, setMeetupsOn } from '@/lib/meetups/prefs'

function Row({ title, body, on, onChange }: { title: string; body: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <T bold size={15.5}>{title}</T>
        <T muted size={13} style={{ marginTop: 2 }}>{body}</T>
      </View>
      <Switch value={on} onValueChange={onChange} accessibilityLabel={title} trackColor={{ true: C.teal, false: '#2a302e' }} thumbColor={on ? '#e8fffb' : '#9a9a9a'} />
    </View>
  )
}

export default function Settings() {
  const [p, setP] = useState(feedbackPrefs())
  const [meet, setMeet] = useState(meetupsOn())
  useEffect(() => onMeetupPref(() => setMeet(meetupsOn())), [])
  useEffect(() => {
    const off = onFeedbackPrefs(() => setP(feedbackPrefs()))
    return () => {
      off()
    }
  }, [])
  const sys = systemFeedbackState()
  const phoneQuiet = sys.ringer !== 2 || sys.dnd || !sys.touchSounds
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}>
      <Display size={26}>Settings</Display>
      <T muted>Saved on this phone only.</T>
      <Panel>
        <Row title="Sound" body="Short, quiet tones for taps, the card, stamps and trophies." on={p.sound} onChange={(v) => setFeedbackPref('sound', v)} />
        <View style={{ height: 1, backgroundColor: C.line }} />
        <Row title="Haptics" body="Small vibrations for the same moments." on={p.haptics} onChange={(v) => setFeedbackPref('haptics', v)} />
      </Panel>
      <T muted size={13}>
        Sounds also stay off when your phone is on silent or vibrate, in Do Not Disturb, or when Android&apos;s Touch sounds setting is off. Haptics follow Android&apos;s Touch feedback setting.
      </T>
      {MEETUPS_BUILD ? (
        <Panel>
          <Row title="Meetups on devnet" body="Test build. Meetup records live on Solana devnet (test SOL, no real value). Switch your wallet to devnet too." on={meet} onChange={(v) => setMeetupsOn(v)} />
          <T mono size={11} muted>Server: {SITE.replace(/^https?:\/\//, '')}</T>
        </Panel>
      ) : null}
      {p.sound && phoneQuiet ? <T size={13} color={C.warn}>Your phone is quiet right now, so sounds won&apos;t play.</T> : null}
    </ScrollView>
  )
}
