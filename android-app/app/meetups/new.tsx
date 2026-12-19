// Host a meetup: build the poster live, then sign one record with your wallet (devnet).
import React, { useMemo, useState } from 'react'
import { Pressable, Switch, TextInput, View, type TextInputProps } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { friendly } from '@/lib/api'
import { C, F } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { store } from '@/lib/store'
import { walletMessage } from '@/lib/wallet'
import { Btn, Panel, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { LIMITS, WHERE_CHOICES, draftProblems, slugify, whereProblem, type EventDraft, type WhereKind } from '@/lib/meetups/rules'
import { meetupConfig, meetupsApi, saveDoor, stampsChanged, type Prepared } from '@/lib/meetups/api'
import { signMeetupTx } from '@/lib/meetups/wallet'
import { DevnetBadge, Poster, SignSheet } from '@/components/meetups/parts'

function Field(p: TextInputProps & { label: string; max?: number }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T muted size={12.5}>{p.label}</T>
        {p.max ? <T mono size={11} muted>{String(p.value ?? '').length}/{p.max}</T> : null}
      </View>
      <TextInput placeholderTextColor={C.dim} maxLength={p.max} {...p} style={[{ marginTop: 4, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: C.text, fontFamily: F.sans, fontSize: 15, backgroundColor: C.panel2 }, p.style]} />
    </View>
  )
}
function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const b = { width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', backgroundColor: C.panel2 } as const
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <T muted size={12.5}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Pressable accessibilityLabel={`Less ${label}`} onPress={() => { cue('snap'); onMinus() }} style={b}><T size={20}>−</T></Pressable>
        <T mono bold style={{ minWidth: 110, textAlign: 'center' }}>{value}</T>
        <Pressable accessibilityLabel={`More ${label}`} onPress={() => { cue('snap'); onPlus() }} style={b}><T size={20}>+</T></Pressable>
      </View>
    </View>
  )
}

function startOfNextHour() {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  return Math.floor(d.getTime() / 1000)
}

export default function NewMeetup() {
  const { label } = useLocalSearchParams<{ label: string }>()
  const [title, setTitle] = useState('')
  const [slugTyped, setSlugTyped] = useState<string | null>(null)
  const [starts, setStarts] = useState(startOfNextHour)
  const [hours, setHours] = useState(2)
  const [cap, setCap] = useState(30)
  const [online, setOnline] = useState(true) // online first
  const [place, setPlace] = useState('')
  const [about, setAbout] = useState('')
  const [link1, setLink1] = useState('')
  const [link2, setLink2] = useState('')
  const [whereKind, setWhereKind] = useState<WhereKind>('space')
  const [where, setWhere] = useState('')
  const [flyer, setFlyer] = useState('')
  const [ok, setOk] = useState(false)
  const [sheet, setSheet] = useState<Prepared | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const slug = slugTyped ?? slugify(title)
  const draft: EventDraft = useMemo(
    () => ({ title: title.trim(), slug, starts, ends: starts + hours * 3600, cap, online, place: online ? '' : place.trim(), about: about.trim(), links: online ? [where, link2].map((l) => l.trim()).filter(Boolean) : [link1, link2].map((l) => l.trim()).filter(Boolean), flyer: flyer.trim() }),
    [title, slug, starts, hours, cap, online, place, about, link1, link2, where, flyer],
  )
  const whereIssue = online ? whereProblem(whereKind, where) : null
  const problems = [...draftProblems(draft), ...(whereIssue ? [whereIssue] : [])]
  const dayLabel = new Date(starts * 1000).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const timeLabel = new Date(starts * 1000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

  const publish = async () => {
    setMsg(null)
    if (problems.length) return setMsg(problems[0])
    if (!ok) return setMsg('Tick the box to confirm you run this event.')
    const wallet = await store.wallet()
    if (!wallet) return setMsg('Connect your wallet on the Meetups tab first.')
    setBusy('prepare')
    try {
      setSheet(await meetupsApi.prepareEvent(String(label), wallet, draft))
    } catch (e) {
      cue('error')
      setMsg(friendly(e))
    } finally {
      setBusy(null)
    }
  }
  const sign = async () => {
    if (!sheet) return
    setBusy('sign')
    try {
      const [cfg, wallet] = await Promise.all([meetupConfig(), store.wallet()])
      const sent = await signMeetupTx('event', sheet, wallet!, cfg)
      if (sent.doorKey && sent.onlineCode) await saveDoor(sent.attestation, { doorKey: sent.doorKey, onlineCode: sent.onlineCode })
      cue('confirm')
      stampsChanged()
      setSheet(null)
      router.replace({ pathname: '/m/[label]/[slug]', params: { label: String(label), slug, created: '1' } })
    } catch (e) {
      cue('error')
      setMsg(walletMessage(e))
      setSheet(null)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Screen>
        <View style={{ marginBottom: 10 }}><DevnetBadge /></View>
      <T size={12.5} color={C.warn} style={{ marginTop: 8, marginBottom: 4 }}>Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</T>
        <Poster title={title} label={String(label)} starts={starts} ends={starts + hours * 3600} place={online ? 'Online' : place} online={online} flyer={flyer} style={{ marginBottom: 16, marginHorizontal: 24 }} />
        <Panel>
          <Field label="Name" value={title} onChangeText={setTitle} max={LIMITS.title} placeholder="Seeker Space tonight" />
          <Field label={`Link · ${label}.skr.site/${slug || '…'}`} value={slug} onChangeText={(v) => setSlugTyped(v.toLowerCase().replace(/[^a-z0-9-]/g, ''))} max={40} autoCapitalize="none" />
          <Stepper label="Day" value={dayLabel} onMinus={() => setStarts((s) => Math.max(startOfNextHour(), s - 86400))} onPlus={() => setStarts((s) => s + 86400)} />
          <Stepper label="Starts" value={timeLabel} onMinus={() => setStarts((s) => Math.max(Math.floor(Date.now() / 1000), s - 900))} onPlus={() => setStarts((s) => s + 900)} />
          <Stepper label="Hours" value={`${hours} h`} onMinus={() => setHours((h) => Math.max(1, h - 1))} onPlus={() => setHours((h) => Math.min(12, h + 1))} />
          <Stepper label="Spots" value={String(cap)} onMinus={() => setCap((c) => Math.max(LIMITS.capMin, c - (c > 50 ? 10 : 1)))} onPlus={() => setCap((c) => Math.min(LIMITS.capMax, c + (c >= 50 ? 10 : 1)))} />
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {[['In person', false], ['Online', true]].map(([t, v]) => (
              <Pressable key={String(t)} onPress={() => { cue('toggle'); setOnline(v as boolean) }} style={{ flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: online === v ? C.teal : C.line, backgroundColor: online === v ? C.tealDim : C.panel2, alignItems: 'center' }}>
                <T bold color={online === v ? C.teal : C.text}>{String(t)}</T>
              </Pressable>
            ))}
          </View>
          {!online ? <Field label="Place" value={place} onChangeText={setPlace} max={LIMITS.place} placeholder="Public venue, city" /> : (
            <View style={{ marginBottom: 4 }}>
              <T muted size={12.5}>Online: you&apos;ll get a check-in code to say in your call. The code is what earns the stamp.</T>
              <T muted size={12.5} style={{ marginTop: 10 }}>Where</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, marginBottom: 10 }}>
                {WHERE_CHOICES.map((c) => (
                  <Pressable key={c.kind} accessibilityRole="button" accessibilityState={{ selected: whereKind === c.kind }} onPress={() => { cue('toggle'); setWhereKind(c.kind) }} style={{ width: '48%', flexGrow: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: whereKind === c.kind ? C.teal : C.line, backgroundColor: whereKind === c.kind ? C.tealDim : C.panel2, alignItems: 'center' }}>
                    <T bold size={14} color={whereKind === c.kind ? C.teal : C.text}>{c.label}</T>
                  </Pressable>
                ))}
              </View>
              <Field label="Where link (https)" accessibilityLabel="Where link" value={where} onChangeText={setWhere} max={LIMITS.link} autoCapitalize="none" keyboardType="url" placeholder={WHERE_CHOICES.find((c) => c.kind === whereKind)?.placeholder} />
              <T muted size={12} style={{ marginTop: -6, marginBottom: 10 }}>Guests see a Join button on the event page, with the real site name next to it.</T>
            </View>
          )}
          <Field label="About" value={about} onChangeText={setAbout} max={LIMITS.about} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
          {!online ? <Field label="Link (https)" value={link1} onChangeText={setLink1} max={LIMITS.link} autoCapitalize="none" placeholder="https://" /> : null}
          <Field label={online ? "Extra link (https)" : "Second link (https)"} value={link2} onChangeText={setLink2} max={LIMITS.link} autoCapitalize="none" placeholder="https://" />
          <Field label="Flyer image link (https, ipfs:// or ar://)" value={flyer} onChangeText={setFlyer} max={LIMITS.flyer} autoCapitalize="none" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Switch value={ok} onValueChange={(v) => { cue('toggle'); setOk(v) }} trackColor={{ true: C.teal, false: '#2a302e' }} thumbColor={ok ? '#e8fffb' : '#9a9a9a'} />
            <T muted size={12.5} style={{ flex: 1 }}>I run this event, it&apos;s free, and it&apos;s in a public place or online.</T>
          </View>
        </Panel>
        {msg ? <T size={13} color={C.warn} style={{ marginBottom: 10 }}>{msg}</T> : null}
        <Btn title="Publish" busy={busy === 'prepare'} onPress={publish} />
        <T muted size={12} style={{ marginTop: 8 }}>Your wallet pays a small devnet record rent. Nothing else.</T>
      </Screen>
      <SignSheet open={!!sheet} title="Publish your meetup" prepared={sheet} busy={busy === 'sign'} onSign={sign} onClose={() => setSheet(null)} />
    </>
  )
}
