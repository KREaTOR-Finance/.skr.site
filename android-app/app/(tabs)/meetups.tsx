// Meetups tab: host one with your .skr name, see what you're going to, open any event link.
import React, { useCallback, useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { friendly } from '@/lib/api'
import { C, F } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { store } from '@/lib/store'
import { walletMessage } from '@/lib/wallet'
import { Btn, ErrorState, H2, LinkText, Panel, SearchBar, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { meetupConfig, meetupsApi, onStampsChanged, type EventView, type Mine } from '@/lib/meetups/api'
import { connectMeetupWallet, disconnectMeetupWallet } from '@/lib/meetups/wallet'
import { DevnetBadge, fmtWhen, short } from '@/components/meetups/parts'
import { StampsGrid } from '@/components/meetups/stamps-grid'

function EventRow({ e, tag }: { e: EventView; tag: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { cue('tap'); router.push(`/m/${e.label}/${e.slug}`) }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ width: 46, height: 56, borderRadius: 10, backgroundColor: '#062b25', borderWidth: 1, borderColor: '#2a2d2c', alignItems: 'center', justifyContent: 'center' }}>
        <T mono size={10} color={C.teal}>{new Date(e.starts * 1000).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</T>
        <T style={{ fontFamily: F.display, fontSize: 20 }}>{new Date(e.starts * 1000).getDate()}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T bold numberOfLines={1}>{e.title}</T>
        <T muted size={12.5} numberOfLines={1}>{fmtWhen(e.starts)} · {e.online ? 'Online' : e.place}</T>
      </View>
      <T mono size={11} color={tag === 'INKED' ? C.teal : C.muted}>{tag}</T>
    </Pressable>
  )
}

export default function Meetups() {
  const [wallet, setWallet] = useState<string | null>(null)
  const [mine, setMine] = useState<Mine | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [tick, setTick] = useState(0)
  const [now] = useState(() => Date.now() / 1000)

  useFocusEffect(useCallback(() => { store.wallet().then(setWallet) }, []))
  useEffect(() => onStampsChanged(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    if (!wallet) return
    let dead = false
    Promise.all([meetupConfig(), meetupsApi.mine(wallet)])
      .then(([, m]) => { if (!dead) { setMine(m); setErr(null) } })
      .catch((e) => !dead && setErr(friendly(e)))
    return () => { dead = true }
  }, [wallet, tick])

  const connect = async () => {
    setMsg(null)
    setBusy(true)
    try {
      setWallet(await connectMeetupWallet())
      cue('success')
    } catch (e) {
      cue('error')
      setMsg(walletMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const disconnect = async () => {
    await disconnectMeetupWallet()
    setWallet(null)
    setMine(null)
    setErr(null)
    setMsg(null)
  }
  const go = () => {
    const v = q.trim().toLowerCase()
    const m = v.match(/(?:^|\/\/)([a-z0-9-]+)\.skr\.site\/([a-z0-9-]+)/) || v.match(/\/m\/([a-z0-9-]+)\/([a-z0-9-]+)/) || v.match(/^([a-z0-9-]+)(?:\.skr)?\/([a-z0-9-]+)$/)
    if (!m) return setMsg('Paste an event link like name.skr.site/meetup.')
    cue('tap')
    router.push(`/m/${m[1]}/${m[2]}`)
  }

  return (
    <Screen title="Meetups" lede="Host it online or in person. Guests register, check in, and get a stamp on their Passport." onRefresh={() => setTick((n) => n + 1)} refreshing={false}>
      <View style={{ marginBottom: 12 }}><DevnetBadge /></View>
      <T size={12.5} color={C.warn} style={{ marginTop: 8, marginBottom: 4 }}>Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</T>
      <Animated.View entering={FadeInDown} style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        {[['1', 'Host', 'Publish it'], ['2', 'Register', 'Get a visa'], ['3', 'Check in', 'Ink a stamp']].map(([n, a, b]) => (
          <View key={n} style={{ flex: 1, backgroundColor: C.panel, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 12 }}>
            <T mono size={11} color={C.teal}>{n}</T>
            <T bold>{a}</T>
            <T muted size={12}>{b}</T>
          </View>
        ))}
      </Animated.View>
      {!wallet ? (
        <Panel>
          <T muted size={13.5}>Connect so you can host, register, or check in. Only your public address is shared. Nothing is signed or moved until you approve it.</T>
          <Btn title="Connect wallet" busy={busy} onPress={connect} style={{ marginTop: 10 }} />
        </Panel>
      ) : (
        <Panel>
          {mine?.hostAs ? (
            <Btn title={`Host as ${mine.hostAs}.skr`} onPress={() => router.push({ pathname: '/meetups/new', params: { label: mine.hostAs! } })} />
          ) : mine ? (
            <T muted size={13.5}>Hosting needs a .skr name on this wallet. You can still register and check in.</T>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <T mono size={11} muted>Wallet {short(wallet)} · devnet</T>
            <LinkText size={12} onPress={disconnect}>Disconnect</LinkText>
          </View>
        </Panel>
      )}
      {err ? <ErrorState message={err} onRetry={() => setTick((n) => n + 1)} /> : null}
      {msg ? <T size={13} color={C.warn} style={{ marginBottom: 10 }}>{msg}</T> : null}
      {mine?.hosting.length ? (
        <Panel>
          <H2>Hosting</H2>
          {mine.hosting.map((e) => <EventRow key={e.address} e={e} tag={e.ends < now ? 'DONE' : 'HOST'} />)}
        </Panel>
      ) : null}
      {mine?.going.length ? (
        <Panel>
          <H2>Going</H2>
          {mine.going.map((e) => <EventRow key={e.address} e={e} tag={e.checkedIn ? 'INKED' : 'VISA'} />)}
        </Panel>
      ) : null}
      <StampsGrid wallet={wallet} title="Your stamps" />
      <Panel>
        <H2>Open an event</H2>
        <SearchBar value={q} onChange={setQ} onSubmit={go} placeholder="name.skr.site/meetup" />
      </Panel>
    </Screen>
  )
}
