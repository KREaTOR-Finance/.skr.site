import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { api, friendly, type PassportView } from '@/lib/api'
import { sol, solscanAcct } from '@/lib/format'
import { store } from '@/lib/store'
import { C } from '@/lib/theme'
import { cue } from '@/lib/feedback'
import { connectWallet, walletMessage } from '@/lib/wallet'
import { Btn, Chip, ErrorState, H2, LinkText, Note, Panel, SearchBar, Skeleton, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { Tutorial } from '@/components/tutorial'
import { CARD_COLORS, PassportCard } from '@/components/passport-card'
import { StampsGrid } from '@/components/meetups/stamps-grid'
import { meetupsOn, onMeetupPref } from '@/lib/meetups/prefs'
import { clearSavedSearches, getSavedSearches, onSavedSearches, rememberSearch, savedLabel } from '@/lib/savedSearches'

function SavedChips({ list, onPick, onClear }: { list: string[]; onPick: (v: string) => void; onClear: () => void }) {
  if (!list.length) return null
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }} accessibilityLabel="Your recent searches">
      <T muted size={12} style={{ marginRight: 8, marginBottom: 8 }}>Recent</T>
      {list.map((v) => (
        <Chip key={v} label={savedLabel(v)} onPress={() => onPick(v)} />
      ))}
      <Chip label="Clear" cue={null} onPress={onClear} />
    </View>
  )
}

function Tiles() {
  const tile = { flex: 1, backgroundColor: C.panel, borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 14, gap: 4 } as const
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
      <Pressable accessibilityRole="button" onPress={() => { cue('tab'); router.navigate('/scan') }} style={tile}>
        <T bold>SeekerScan</T>
        <T muted size={12.5}>Any wallet or tx, in plain words</T>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => { cue('tab'); router.push('/burn') }} style={tile}>
        <T bold>SKR buy &amp; burn</T>
        <T muted size={12.5}>Daily burns, counted on-chain</T>
      </Pressable>
    </View>
  )
}
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

function normalize(input: string): string | null {
  const v = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\.skr\.site\/?$/, '').replace(/\.skr$/, '')
  if (!/^[a-z0-9-]{1,63}$/.test(v) || v.startsWith('-') || v.endsWith('-')) return null
  return v
}

export default function Passport() {
  const params = useLocalSearchParams<{ name?: string; refresh?: string }>()
  const [q, setQ] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [view, setView] = useState<PassportView | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [color, setColor] = useState(0)
  const [flip, setFlip] = useState(0)
  const [myWallet, setMyWallet] = useState<string | null>(null)
  const [editMsg, setEditMsg] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [replay, setReplay] = useState(0)
  const [picStatus, setPicStatus] = useState<'ok' | 'broken' | 'none'>('ok')
  const [sample, setSample] = useState(false)
  const [saved, setSaved] = useState<string[]>([])
  const [focused, setFocused] = useState(true)
  const [cardVisible, setCardVisible] = useState(true)
  const [meet, setMeet] = useState(meetupsOn())
  useEffect(() => onMeetupPref(() => setMeet(meetupsOn())), [])
  const cardBox = useRef({ y: 0, h: 0 })
  const winH = useWindowDimensions().height
  const onScroll = useCallback(
    (y: number) => {
      const b = cardBox.current
      const v = b.y < y + winH && b.y + b.h > y
      setCardVisible((p) => (p === v ? p : v))
    },
    [winH],
  )

  const load = useCallback(async (label: string, keep = true) => {
    setErr(null)
    setLoading(true)
    setView(null)
    setEditMsg(null)
    try {
      const v = await api.passport(label)
      setView(v)
      if (v.owner && keep) store.setLastName(label)
    } catch (e) {
      setErr(friendly(e))
    } finally {
      setLoading(false)
    }
  }, [])

  const submit = useCallback(
    async (raw: string, isSample = false, remember = true) => {
      const input = raw.trim()
      if (!input) return
      if (remember) rememberSearch(input).then(setSaved)
      setSample(isSample)
      setErr(null)
      // A new search replaces the old card, so an error never sits above someone else's Passport.
      setView(null)
      setName(null)
      setEditMsg(null)
      if (BASE58.test(input)) {
        setLoading(true)
        try {
          const r = await api.reverse(input)
          if (r.status === 'found' && r.domain) {
            const label = r.domain.replace(/\.skr$/, '')
            setName(label)
            setQ(r.domain)
            return load(label, !isSample)
          }
          setLoading(false)
          return setErr(r.message || 'No .skr name was found for this wallet yet.')
        } catch (e) {
          setLoading(false)
          return setErr(friendly(e))
        }
      }
      const label = normalize(input)
      if (!label) return setErr("That isn't a valid .skr name. Names use letters, numbers and hyphens, and can be up to 63 characters.")
      setName(label)
      setQ(`${label}.skr`)
      load(label, !isSample)
    },
    [load],
  )

  useEffect(() => {
    store.color().then(setColor)
    store.wallet().then(setMyWallet)
    getSavedSearches().then(setSaved)
    // Fresh install: no auto-loaded card. Otherwise reopen the last Passport searched on this device,
    // or the connected wallet's Passport if nothing was searched yet.
    if (!params.name)
      Promise.all([store.lastName(), store.wallet()]).then(([n, w]) => {
        if (n) submit(n, false, false)
        else if (w) submit(w, false, false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => onSavedSearches(setSaved), [])
  useEffect(() => {
    if (params.name) submit(params.name)
  }, [params.name, params.refresh, submit])
  useFocusEffect(
    useCallback(() => {
      store.wallet().then(setMyWallet)
      setFocused(true)
      return () => setFocused(false)
    }, []),
  )

  const connectMine = async () => {
    setEditMsg(null)
    setConnecting(true)
    try {
      const address = await connectWallet()
      await store.setWallet(address)
      setMyWallet(address)
      setQ(address)
      submit(address)
    } catch (e) {
      setEditMsg(walletMessage(e))
    } finally {
      setConnecting(false)
    }
  }

  const owner = view?.owner
  const isMine = !!owner && myWallet === owner
  const openEditor = () => router.push({ pathname: '/edit', params: { name: name!, owner: owner! } })
  const checkOwnership = async () => {
    if (!owner) return
    setEditMsg(null)
    setConnecting(true)
    try {
      const address = await connectWallet()
      await store.setWallet(address)
      setMyWallet(address)
      if (address === owner) {
        cue('success')
        openEditor()
      } else {
        cue('error')
        setEditMsg(`This wallet (${address.slice(0, 4)}…${address.slice(-4)}) doesn't own ${view?.domain}. Only the wallet that holds the name can edit it. Nothing was signed.`)
      }
    } catch (e) {
      cue('error')
      setEditMsg(walletMessage(e))
    } finally {
      setConnecting(false)
    }
  }

  const facts = view?.owner
    ? {
        name: view.domain,
        address: view.owner,
        sgt: view.profile?.sgt === 'yes',
        liquid: view.profile?.liquid ?? 0,
        staked: view.profile?.staked ?? 0,
        yieldEarned: view.profile?.yieldEarned ?? 0,
        sol: view.lamports === null ? '—' : sol(view.lamports, 3),
        picture: view.picture,
      }
    : null

  return (
    <Screen title="Your Seeker Passport" lede="Your on-chain ID, read from Solana. Drag to spin, tap to flip." header={<Tutorial />} onRefresh={name ? () => load(name) : undefined} refreshing={false} onScroll={onScroll}>
      <T size={12.5} color={C.warn} style={{ marginBottom: 10 }}>Testing phase. Meetup records are on Solana devnet, and a devnet reset can wipe those records and their stamps.</T>
      <SearchBar value={q} onChange={setQ} onSubmit={() => submit(q)} placeholder="Your name.skr or wallet" busy={loading} />
      {err ? <ErrorState message={err} onRetry={name ? () => load(name) : undefined} /> : null}
      <SavedChips list={saved} onPick={(v) => { setQ(v); submit(v) }} onClear={() => { clearSavedSearches(); store.setLastName('') }} />
      {!name && !err && !loading ? (
        <Panel>
          <T muted>Connect your Seeker wallet, or search any .skr name or wallet address above, to see a Passport.</T>
          {!myWallet ? (
            <Btn kind="ghost" title="Connect wallet" busy={connecting} onPress={connectMine} style={{ marginTop: 12 }} />
          ) : null}
          {editMsg && !name ? <T size={13} color={C.warn} style={{ marginTop: 10 }}>{editMsg}</T> : null}
        </Panel>
      ) : null}
      {loading ? <Panel><Skeleton lines={4} /></Panel> : null}
      {view && !view.owner ? (
        view.status === 'invalid' ? (
          <ErrorState message={view.message || "That isn't a valid .skr name."} />
        ) : view.status === 'error' ? (
          <ErrorState message="Solana or our name lookup is slow or temporarily down. This isn't a problem with the name itself." onRetry={() => name && load(name)} />
        ) : (
          <Panel>
            <H2>{view.domain} isn&apos;t claimed yet</H2>
            <T muted>No owner yet. Claim it on AllDomains.</T>
            <View style={{ marginTop: 10 }}>
              <LinkText url="https://alldomains.id">Open AllDomains ↗</LinkText>
            </View>
          </Panel>
        )
      ) : null}
      {!facts ? <View style={{ marginTop: 12 }}><Tiles /></View> : null}
      {view && facts ? (
        <>
          <View onLayout={(e) => { cardBox.current = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height } }}>
            <PassportCard d={facts} color={color} flipSignal={flip} replaySignal={replay} active={focused && cardVisible} onPicStatus={setPicStatus} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', gap: 8 }} accessibilityLabel="Card color, preview only">
              {CARD_COLORS.map(([n, c], i) => (
                <Pressable key={n} accessibilityRole="button" accessibilityLabel={n} accessibilityState={{ selected: i === color }} onPress={() => { cue('toggle'); setColor(i); store.setColor(i) }} style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c, borderWidth: 2, borderColor: i === color ? '#fff' : 'transparent' }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row' }}>
              <Chip label="Stamps" cue={null} onPress={() => setReplay((r) => r + 1)} />
              <Chip label="Flip card" cue={null} onPress={() => setFlip((f) => f + 1)} />
            </View>
          </View>
          <Note>{sample ? 'Sample card. Search a name to see yours. Preview colors are not saved.' : 'Preview only, not saved.'}</Note>
          {view.pictureStatus === 'unsupported' ? <Note>This picture link isn&apos;t supported, so you see the SKR raven.{!view.wrapped ? <>{' '}<LinkText size={12.5} onPress={isMine ? openEditor : checkOwnership}>Edit your picture</LinkText></> : null}</Note> : null}
          {view.pictureStatus === 'ok' && picStatus === 'broken' ? <Note>The picture didn&apos;t load, so you see the SKR raven.{!view.wrapped ? <>{' '}<LinkText size={12.5} onPress={isMine ? openEditor : checkOwnership}>Edit your picture</LinkText></> : null}</Note> : null}
          {view.pictureStatus === 'missing' ? <Note>No picture set, so you see the SKR raven.{!view.wrapped ? <>{' '}<LinkText size={12.5} onPress={isMine ? openEditor : checkOwnership}>Edit your picture</LinkText></> : null}</Note> : null}
          {view.profile?.unavailable ? <Note>Balances unavailable right now. Pull down to refresh.</Note> : null}

          {meet ? <StampsGrid wallet={view.owner} /> : null}

          <Tiles />

          <Panel>
            <H2>Links</H2>
            {view.links.length ? (
              view.links.map((l) => (
                <View key={l.record} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line }}>
                  <T muted size={13}>{l.label}</T>
                  {l.href ? <LinkText url={l.href}>{l.text} ↗</LinkText> : <T mono size={13}>{l.text}</T>}
                </View>
              ))
            ) : (
              <T muted size={13}>No links set yet.</T>
            )}
            <View style={{ flexDirection: 'row', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
              <LinkText onPress={() => router.navigate({ pathname: '/scan', params: { q: view.owner! } })}>See activity in Scan</LinkText>
              <LinkText url={solscanAcct(view.owner!)}>View on Solscan ↗</LinkText>
            </View>
          </Panel>

          <Panel>
            <H2>Edit this Passport</H2>
            {view.wrapped ? (
              <T muted>This name is wrapped as an NFT, so SKR.site can&apos;t edit its records.</T>
            ) : isMine ? (
              <>
                <T muted size={13.5}>You own {view.domain}. Change its picture and links. You see the deposit and fee before your wallet signs.</T>
                <Btn title="Edit Passport" onPress={openEditor} style={{ marginTop: 12 }} />
                <View style={{ marginTop: 10 }}>
                  <LinkText size={12.5} onPress={() => { store.setWallet(null); setMyWallet(null) }}>Forget this wallet on this device</LinkText>
                </View>
              </>
            ) : (
              <>
                <T muted size={13.5}>Own this name? Connect its wallet (Seed Vault on Seeker). Only your public address is shared. Nothing is signed.</T>
                <Btn kind="ghost" title="Connect wallet to edit" busy={connecting} onPress={checkOwnership} style={{ marginTop: 12 }} />
              </>
            )}
            {editMsg ? <T size={13} color={C.warn} style={{ marginTop: 10 }}>{editMsg}</T> : null}
          </Panel>
        </>
      ) : null}
    </Screen>
  )
}
