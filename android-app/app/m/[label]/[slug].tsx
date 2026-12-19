// One meetup, native. Opened from the Meetups tab, a shared link (App Link / skrsite://m/<name>/<slug>),
// or the door QR. Register = your pending visa. Check in = the stamp slams down in ink.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Modal, Pressable, Share, TextInput, View } from 'react-native'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, { FadeInDown, useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'
import { api, friendly } from '@/lib/api'
import { C, F, SITE } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { store } from '@/lib/store'
import { walletMessage } from '@/lib/wallet'
import { Btn, ErrorState, LinkText, Panel, Skeleton, T, open } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { Backdrop } from '@/ui/backdrop'
import { checkInOpen, joinLabel, joinLinkOf, linkDomain, onlineWhereLine } from '@/lib/meetups/rules'
import { normalizeCode, qrCode, currentWindow, WINDOW_MS } from '@/lib/meetups/codes'
import { doorMessage } from '@/lib/meetups/guard'
import { eventLink, meetupConfig, meetupsApi, saveDoor, savedDoor, stampsChanged, type EventDetails, type MeetupConfig, type Prepared } from '@/lib/meetups/api'
import { connectMeetupWallet, disconnectMeetupWallet, signDoorMessage, signMeetupTx } from '@/lib/meetups/wallet'
import { Countdown, DevnetBadge, Poster, QrSvg, SignSheet, SpotsRing, VisaStamp, short } from '@/components/meetups/parts'

type Kind = 'registration' | 'checkin'

export default function EventScreen() {
  const p = useLocalSearchParams<{ label: string; slug: string; c?: string; created?: string }>()
  const label = String(p.label || '').toLowerCase()
  const slug = String(p.slug || '').toLowerCase()
  const [cfg, setCfg] = useState<MeetupConfig | null>(null)
  const [d, setD] = useState<EventDetails | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [wallet, setWallet] = useState<string | null>(null)
  const [code, setCode] = useState(normalizeCode(String(p.c || '')))
  const [visa, setVisa] = useState<'pending' | 'inking' | 'inked' | null>(null)
  const [sheet, setSheet] = useState<{ kind: Kind; prepared: Prepared } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [door, setDoor] = useState<{ doorKey: string; onlineCode: string } | null>(null)
  const [tick, setTick] = useState(0)
  const [nowSec, setNowSec] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const t = setInterval(() => setNowSec(Date.now() / 1000), 15_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    store.wallet().then(setWallet)
    meetupConfig().then(setCfg).catch((e) => setErr(friendly(e)))
  }, [])
  useEffect(() => {
    if (p.c) setCode(normalizeCode(String(p.c)))
  }, [p.c])
  useEffect(() => {
    if (!cfg?.enabled) return
    let dead = false
    meetupsApi
      .event(label, slug, wallet)
      .then((v) => {
        if (dead) return
        setD(v)
        setErr(null)
        if (v.me?.checkedIn) setVisa((s) => (s === 'inking' ? s : 'inked'))
        else if (v.me?.entrant) setVisa((s) => s ?? 'pending')
      })
      .catch((e) => !dead && setErr(friendly(e)))
    return () => {
      dead = true
    }
  }, [cfg?.enabled, label, slug, wallet, tick])
  const reload = useCallback(() => setTick((n) => n + 1), [])

  const connect = async () => {
    setMsg(null)
    setBusy('connect')
    try {
      const a = await connectMeetupWallet()
      setWallet(a)
      cue('success')
    } catch (e) {
      cue('error')
      setMsg(walletMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const prepare = async (kind: Kind) => {
    if (!wallet) return connect()
    setMsg(null)
    setBusy(kind)
    try {
      const prepared = kind === 'registration' ? await meetupsApi.prepareRegister(label, slug, wallet) : await meetupsApi.prepareCheckin(label, slug, wallet, code)
      setSheet({ kind, prepared })
    } catch (e) {
      cue('error')
      setMsg(friendly(e))
    } finally {
      setBusy(null)
    }
  }

  const sign = async () => {
    if (!sheet || !cfg || !wallet) return
    setBusy('sign')
    try {
      await signMeetupTx(sheet.kind, sheet.prepared, wallet, cfg)
      setSheet(null)
      if (sheet.kind === 'registration') {
        cue('confirm')
        setVisa('pending')
      } else {
        setVisa('inking')
        setTimeout(() => setVisa('inked'), 1400)
      }
      stampsChanged()
      reload()
    } catch (e) {
      cue('error')
      setMsg(walletMessage(e))
      setSheet(null)
    } finally {
      setBusy(null)
    }
  }

  const openDoor = async () => {
    if (!d || !wallet) return
    setMsg(null)
    const saved = await savedDoor(d.event.address)
    if (saved) {
      cue('tap')
      return setDoor(saved)
    }
    setBusy('door')
    try {
      const text = doorMessage(d.event.address, label, slug, Math.floor(Date.now() / 1000))
      const signature = await signDoorMessage(text, wallet)
      const r = await meetupsApi.door(wallet, text, signature)
      await saveDoor(d.event.address, { doorKey: r.doorKey, onlineCode: r.onlineCode })
      cue('success')
      setDoor({ doorKey: r.doorKey, onlineCode: r.onlineCode })
    } catch (e) {
      cue('error')
      setMsg(walletMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const toPassport = async () => {
    cue('tab')
    if (!wallet) return router.navigate('/')
    try {
      const r = await api.reverse(wallet)
      if (r.status === 'found' && r.domain) return router.navigate({ pathname: '/', params: { name: r.domain, refresh: String(Date.now()) } })
    } catch {}
    router.navigate('/meetups')
  }

  const leave = (url: string, join = false) =>
    Alert.alert('Leaving SKR.site', `This link goes to ${linkDomain(url)}. The host added it; SKR.site hasn't checked it.\n\n${url}\n\nNever enter a seed phrase, and never connect your wallet to a site you don't trust.`, [
      { text: 'Stay', style: 'cancel' },
      { text: join ? `Open ${linkDomain(url)}` : 'Open', onPress: () => open(url) },
    ])

  const e = d?.event
  const link = eventLink(SITE, label, slug)
  const isOpen = e ? checkInOpen(e.starts, e.ends, nowSec) : false
  const ended = e ? e.ends < nowSec : false
  const me = d?.me
  const join = e ? joinLinkOf(e) : null
  const otherLinks = e ? e.links.filter((l) => l !== join) : []

  return (
    <>
      <Stack.Screen options={{ title: '', headerTransparent: true }} />
      <Screen onRefresh={reload} refreshing={false}>
        <View style={{ marginTop: 30, marginBottom: 10 }}><DevnetBadge /></View>
        <T size={12.5} color={C.warn} style={{ marginBottom: 8 }}>Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</T>
        {cfg && !cfg.enabled ? <ErrorState message="Meetups aren't switched on in this build's server yet." /> : null}
        {err ? <ErrorState message={err} onRetry={reload} /> : null}
        {!d && !err ? <Panel><Skeleton lines={6} /></Panel> : null}
        {e && d ? (
          <>
            {p.created ? <T color={C.teal} style={{ marginBottom: 8 }}>Published. Share the link and open the door on the day.</T> : null}
            {d.hidden ? <T color={C.warn}>This event is hidden after a report.</T> : null}
            <Poster title={e.title} label={e.label} starts={e.starts} ends={e.ends} place={e.online ? onlineWhereLine(e) : e.place} online={e.online} flyer={e.flyer} />
            <Animated.View entering={FadeInDown.delay(120)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 12 }}>
              <View style={{ gap: 10, flex: 1 }}>
                <Countdown starts={e.starts} ends={e.ends} />
                <T mono size={12} muted>{d.registered} going · {d.checkedIn} in</T>
              </View>
              <SpotsRing left={d.spotsLeft} cap={e.cap} />
            </Animated.View>

            <Pressable onPress={() => { cue('tab'); router.navigate({ pathname: '/', params: { name: `${d.host.label}.skr` } }) }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 12, marginBottom: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.tealDim, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontFamily: F.display, color: C.teal }}>{d.host.label.slice(0, 1).toUpperCase()}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T bold>{d.host.label}.skr</T>
                <T mono size={11.5} muted>Hosted {d.host.hosted} · {d.host.real} real events · {short(d.host.wallet)}</T>
              </View>
              <T color={C.teal}>›</T>
            </Pressable>

            {visa ? <View style={{ marginVertical: 10 }}><VisaStamp state={visa} title={e.title} entrant={me?.entrant} when={e.starts} /></View> : null}

            <Panel>
              {me?.isHost ? (
                <>
                  <T muted size={13.5}>You&apos;re the host. On the day, open the door and let guests scan or type the code.</T>
                  <Btn title={e.online ? 'Show check-in code' : 'Open the door'} busy={busy === 'door'} onPress={openDoor} style={{ marginTop: 10 }} />
                </>
              ) : !wallet ? (
                <>
                  <T muted size={13.5} style={{ marginBottom: 10 }}>Connect so you can host, register, or check in. Only your public address is shared. Nothing is signed or moved until you approve it.</T>
                  <Btn title="Connect wallet" busy={busy === 'connect'} onPress={connect} />
                </>
              ) : me?.checkedIn || visa === 'inked' || visa === 'inking' ? (
                <>
                  <T bold>You&apos;re in. Stamp inked.</T>
                  <Btn kind="ghost" title="See it on your Passport" onPress={toPassport} style={{ marginTop: 10 }} cue={null} />
                </>
              ) : me?.entrant || visa === 'pending' ? (
                <>
                  <T muted size={13.5}>{isOpen ? 'Type the code at the door (or scan the host\'s QR with your camera).' : ended ? 'Check-in has closed.' : 'Check-in opens 2 hours before it starts.'}</T>
                  <TextInput value={code} onChangeText={(v) => setCode(normalizeCode(v))} placeholder="CODE" placeholderTextColor={C.dim} autoCapitalize="characters" autoCorrect={false} maxLength={8} style={{ marginTop: 10, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 12, textAlign: 'center', color: C.text, fontFamily: F.monoBold, fontSize: 24, letterSpacing: 6, backgroundColor: C.panel2 }} />
                  <Btn title="Check in" busy={busy === 'checkin'} disabled={!isOpen || code.length < 6} onPress={() => prepare('checkin')} style={{ marginTop: 10 }} />
                </>
              ) : ended ? (
                <T muted>This event has ended.</T>
              ) : d.spotsLeft <= 0 ? (
                <T muted>All spots are taken.</T>
              ) : (
                <>
                  <Btn title="Register · free" busy={busy === 'registration'} onPress={() => prepare('registration')} />
                  <T muted size={12} style={{ marginTop: 8 }}>You pay a tiny devnet record rent. Free entry.</T>
                </>
              )}
              {msg ? <T size={13} color={C.warn} style={{ marginTop: 10 }}>{msg}</T> : null}
              {wallet ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
                  <T mono size={11} muted>Wallet {short(wallet)} · devnet</T>
                  <LinkText size={12} onPress={async () => { await disconnectMeetupWallet(); setWallet(null); setMsg(null) }}>Disconnect</LinkText>
                </View>
              ) : null}
            </Panel>

            {e.about ? <Panel><T>{e.about}</T></Panel> : null}
            {join ? (
              <Panel>
                <Btn kind="ghost" title={`${joinLabel(join)} ↗`} onPress={() => leave(join, true)} />
                <T muted size={12} style={{ marginTop: 6, textAlign: 'center' }}>Opens <T mono size={12}>{linkDomain(join)}</T> · added by the host</T>
              </Panel>
            ) : null}
            {otherLinks.length ? (
              <Panel>
                {otherLinks.map((l) => (
                  <Pressable key={l} onPress={() => leave(l)} style={{ paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T color={C.teal}>{linkDomain(l)}</T>
                    <T muted size={12}>leaves SKR.site ↗</T>
                  </Pressable>
                ))}
              </Panel>
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginVertical: 8 }}>
              <LinkText onPress={() => { cue('tap'); Share.share({ message: `${e.title} · ${link}` }) }}>Share</LinkText>
              <LinkText url={e.solscan}>View on Solscan ↗</LinkText>
              <LinkText url={`mailto:${cfg?.takedown ?? 'support@skr.site'}?subject=${encodeURIComponent(`Report ${label}.skr/${slug}`)}`}>Report</LinkText>
            </View>
            <T muted size={12}>Community event run by {d.host.label}.skr, not SKR.site. Meet in public places. Never share your seed phrase.</T>
          </>
        ) : null}
      </Screen>
      <SignSheet open={!!sheet} title={sheet?.kind === 'checkin' ? 'Check in' : 'Register'} prepared={sheet?.prepared ?? null} busy={busy === 'sign'} onSign={sign} onClose={() => setSheet(null)} />
      {door && e && d ? <DoorScreen online={e.online} door={door} link={link} title={e.title} label={label} slug={slug} wallet={wallet} onClose={() => setDoor(null)} /> : null}
    </>
  )
}

const ACircle = Animated.createAnimatedComponent(Circle)
function DoorScreen({ online, door, link, title, label, slug, wallet, onClose }: { online: boolean; door: { doorKey: string; onlineCode: string }; link: string; title: string; label: string; slug: string; wallet: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const [win, setWin] = useState(() => currentWindow())
  const [count, setCount] = useState<number | null>(null)
  const last = useRef<number | null>(null)
  const prog = useSharedValue(0)
  useEffect(() => {
    const t = setInterval(() => setWin(currentWindow()), 500)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const left = WINDOW_MS - (Date.now() % WINDOW_MS)
    prog.value = 1 - left / WINDOW_MS
    prog.value = withTiming(1, { duration: left, easing: Easing.linear })
    if (!online) cue('snap')
  }, [win, prog, online])
  useEffect(() => {
    let dead = false
    const poll = () =>
      meetupsApi
        .event(label, slug, wallet)
        .then((v) => {
          if (dead) return
          if (last.current !== null && v.checkedIn > last.current) cue('stamp')
          last.current = v.checkedIn
          setCount(v.checkedIn)
        })
        .catch(() => {})
    poll()
    const t = setInterval(poll, 5000)
    return () => {
      dead = true
      clearInterval(t)
    }
  }, [label, slug, wallet])
  const r = 150
  const len = 2 * Math.PI * r
  const ring = useAnimatedProps(() => ({ strokeDashoffset: len * prog.value }))
  const code = online ? door.onlineCode : qrCode(door.doorKey, win)
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <Backdrop><View style={{ flex: 1, backgroundColor: 'transparent', paddingTop: insets.top + 16, paddingHorizontal: 20, alignItems: 'center' }}>
        <T mono size={12} color={C.teal}>{online ? 'CHECK-IN CODE' : 'THE DOOR'}</T>
        <T numberOfLines={2} style={{ fontFamily: F.display, fontStyle: 'italic', fontSize: 26, textAlign: 'center', marginTop: 6 }}>{title}</T>
        <View style={{ marginTop: 22, width: 2 * r + 20, height: 2 * r + 20, alignItems: 'center', justifyContent: 'center' }}>
          {!online ? (
            <>
              <Svg width={2 * r + 20} height={2 * r + 20} style={{ position: 'absolute' }}>
                <Circle cx={r + 10} cy={r + 10} r={r} stroke="#1f2423" strokeWidth={5} fill="none" />
                <ACircle cx={r + 10} cy={r + 10} r={r} stroke={C.teal} strokeWidth={5} fill="none" strokeDasharray={`${len} ${len}`} rotation={-90} origin={`${r + 10}, ${r + 10}`} animatedProps={ring} strokeLinecap="round" />
              </Svg>
              <Animated.View key={code} entering={FadeInDown.duration(220)}>
                <QrSvg value={`${link}?c=${code}`} size={200} />
              </Animated.View>
            </>
          ) : (
            <T style={{ fontFamily: F.monoBold, fontSize: 54, letterSpacing: 8, color: C.teal }}>{code}</T>
          )}
        </View>
        {!online ? <T style={{ fontFamily: F.monoBold, fontSize: 30, letterSpacing: 6, marginTop: 8 }}>{code}</T> : null}
        <T muted size={13} style={{ marginTop: 6, textAlign: 'center' }}>{online ? 'Say it in the call. Guests type it on the event page.' : 'New code every 30 seconds. Guests scan, or type the code.'}</T>
        <View style={{ marginTop: 22, alignItems: 'center' }}>
          <T style={{ fontFamily: F.monoBold, fontSize: 40 }}>{count ?? '–'}</T>
          <T mono size={11} muted>CHECKED IN</T>
        </View>
        <View style={{ flex: 1 }} />
        <Btn kind="ghost" title="Close the door" onPress={onClose} style={{ alignSelf: 'stretch', marginBottom: insets.bottom + 20 }} />
      </View></Backdrop>
    </Modal>
  )
}
