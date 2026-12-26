import React, { useCallback, useEffect, useRef, useState } from 'react'

import { BackHandler, Pressable, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { api, friendly } from '@/lib/api'
import { solscanAcct } from '@/lib/format'
import { C, F } from '@/lib/theme'
import { Btn, Chip, ErrorState, LinkText, Panel, SearchBar, Skeleton, Tag, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { detectQuery } from '@/lib/seekerscan/detect'
import { explainTransaction, pickPerspective } from '@/lib/seekerscan/explain'
import { renderCard, t } from '@/lib/seekerscan/render'
import { formatRaw, shortAddress } from '@/lib/seekerscan/format'
import { rememberMetadataSymbol, tokenInfo } from '@/lib/seekerscan/tokens'
import { clearSavedSearches, getSavedSearches, onSavedSearches, rememberSearch, savedLabel } from '@/lib/savedSearches'

type Seg = { text: string; mono?: boolean; uncertain?: boolean; address?: string; link?: boolean; named?: boolean }
type View_ = { kind: 'home' } | { kind: 'wallet'; address: string; name?: string } | { kind: 'tx'; sig: string }

const SAMPLE_BURN = 'uGujZcby6SeccpSXnHfujHjUVZYeUUDdAdQ89se2KPR8N1NjdHFGXPd16sVqJy34VdYidrGMPzzwFfaXczUSUZ4'
const names: Record<string, string | null> = {}

function Segs({ segs, onAddr, size = 15 }: { segs: Seg[]; onAddr: (a: string) => void; size?: number }) {
  return (
    <Text style={{ color: C.text, fontFamily: F.sans, fontSize: size, lineHeight: size * 1.45 }}>
      {segs.map((s, i) => (
        <Text
          key={i}
          onPress={s.link && s.address ? () => onAddr(s.address!) : undefined}
          style={[
            s.mono && { fontFamily: F.mono, fontSize: size - 1 },
            s.link && { color: s.named ? C.teal : C.chrome, textDecorationLine: 'underline' },
            s.uncertain && { color: C.warn },
          ]}
        >
          {s.text}
        </Text>
      ))}
    </Text>
  )
}

function dayLabel(ts?: number) {
  if (!ts) return 'Unknown date'
  const d = new Date(ts * 1000)
  const today = new Date()
  const y = new Date(Date.now() - 86400000)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toDateString().slice(0, 10)
}
function timeLabel(ts?: number) {
  if (!ts) return ''
  const d = new Date(ts * 1000)
  let h = d.getHours()
  const ap = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`
}

function Card({ card, onAddr }: { card: any; onAddr: (a: string) => void }) {
  const [why, setWhy] = useState(false)
  const [steps, setSteps] = useState(false)
  const r = renderCard(card, { names })
  const failed = card.status === 'failed'
  return (
    <Panel style={{ padding: 14 }}>
      {r.memo?.looksLikeScam ? (
        <View style={{ alignSelf: 'flex-start', marginBottom: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: 'rgba(255,181,71,.1)', borderWidth: 1, borderColor: 'rgba(255,181,71,.45)' }}>
          <T bold size={12} color={C.warn}>{r.memo.scamLabel}</T>
        </View>
      ) : null}
      <Segs segs={r.sentence} onAddr={onAddr} />
      {r.memo ? (
        // Memo text is shown as plain, non-selectable-as-link text. It is never tappable and never opened.
        <View style={{ marginTop: 10, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 12, backgroundColor: 'rgba(0,0,0,.35)', borderWidth: 1, borderColor: C.line }}>
          <T muted size={11} style={{ letterSpacing: 1, textTransform: 'uppercase', marginBottom: 3 }}>{r.memo.label}</T>
          <T mono size={13} color={C.chrome ?? '#e8e8e8'} style={{ lineHeight: 19 }}>{r.memo.text}</T>
        </View>
      ) : null}
      {r.bestGuess ? (
        <Pressable onPress={() => setWhy(!why)} style={{ marginTop: 6 }} accessibilityRole="button">
          <Tag text={t('ui.bestGuess').toUpperCase() + (why ? ' ▲' : ' ▼')} />
        </Pressable>
      ) : null}
      {why && r.bestGuess ? <View style={{ marginTop: 6 }}><Segs segs={r.bestGuess} onAddr={onAddr} size={13} /></View> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: failed ? C.bad : C.ok }} />
        <T muted size={12}>{t(failed ? 'ui.failed' : 'ui.success')} · {timeLabel(card.timestamp)} · </T>
        <T mono muted size={12}>{formatRaw(BigInt(card.feeLamports || 0), 9)} SOL {t('ui.fee')}</T>
      </View>
      {r.steps.length ? (
        <>
          {card.kind !== 'memo' ? (
            <Pressable onPress={() => setSteps(!steps)} style={{ marginTop: 8 }}>
              <T size={13} color={C.teal}>{t('ui.whatHappened')} {steps ? '▲' : '▼'}</T>
            </Pressable>
          ) : null}
          {steps || card.kind === 'memo' ? r.steps.map((s: Seg[], i: number) => <View key={i} style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}><T muted size={13}>{i + 1}.</T><View style={{ flex: 1 }}><Segs segs={s} onAddr={onAddr} size={13} /></View></View>) : null}
        </>
      ) : null}
      <View style={{ marginTop: 8 }}>
        <LinkText url={card.solscanUrl}>{t('ui.viewOnSolscan')} ↗</LinkText>
      </View>
    </Panel>
  )
}

async function enrichTokens(txs: any[]) {
  const mints = new Set<string>()
  for (const tx of txs) for (const tt of tx.tokenTransfers || []) if (tt.mint && !tokenInfo(tt.mint).verified) mints.add(tt.mint)
  try {
    const found: Record<string, { symbol: string; decimals: number }> = await api.symbols([...mints].slice(0, 40))
    for (const [m, v] of Object.entries(found)) rememberMetadataSymbol(m, v.symbol, v.decimals)
  } catch {
    // Names are optional.
  }
}

function factAddresses(card: any): string[] {
  const out: string[] = []
  const walk = (o: any) => {
    if (!o || typeof o !== 'object') return
    if (o.t === 'addr' && o.address) out.push(o.address)
    Object.values(o).forEach(walk)
  }
  walk(card.sentence)
  return out
}

async function labelNames(addresses: string[]) {
  const todo = [...new Set(addresses)].filter((a) => a && !(a in names)).slice(0, 20)
  if (!todo.length) return false
  todo.forEach((a) => (names[a] = null))
  try {
    const found = await api.names(todo)
    for (const [a, n] of Object.entries(found)) if (n) names[a] = n
    return true
  } catch {
    return false
  }
}

function WalletView({ address, name, onAddr }: { address: string; name?: string; onAddr: (a: string) => void }) {
  const [data, setData] = useState<{ txs: any[]; next?: string; balances: any } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [more, setMore] = useState<'idle' | 'busy' | string>('idle')
  const [, bump] = useState(0)
  const load = useCallback(async () => {
    setErr(null)
    setData(null)
    try {
      const r = await api.wallet(address)
      await enrichTokens(r.history.txs)
      setData({ txs: r.history.txs, next: r.history.next, balances: r.balances })
      const cards = r.history.txs.map((tx: any) => explainTransaction(tx, { viewer: address }))
      if (await labelNames([address, ...cards.flatMap(factAddresses)])) bump((x) => x + 1)
    } catch (e) {
      setErr(friendly(e))
    }
  }, [address])
  useEffect(() => {
    if (name) names[address] = name
    load()
  }, [address, name, load])
  if (err) return <ErrorState message={err} onRetry={load} />
  if (!data) return <Panel><Skeleton lines={4} /></Panel>
  const shown = names[address] || name
  const cards = data.txs.map((tx) => ({ tx, card: explainTransaction(tx, { viewer: address }) }))
  return (
    <>
      <Panel>
        <T bold size={22} style={{ fontFamily: shown ? F.display : F.mono }}>{shown || shortAddress(address)}</T>
        <T mono muted size={12}>{shortAddress(address)}</T>
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 12 }}>
          <View>
            <T muted size={12}>SOL</T>
            <T mono bold size={18}>{formatRaw(data.balances.lamports, 9)}</T>
          </View>
          <View>
            <T muted size={12}>SKR</T>
            <T mono bold size={18}>{formatRaw(data.balances.skrRaw, 6, { maxFraction: 2 })}</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
          <LinkText url={solscanAcct(address)}>View on Solscan ↗</LinkText>
          {shown?.endsWith('.skr') ? <LinkText onPress={() => router.navigate({ pathname: '/', params: { name: shown } })}>Open Passport</LinkText> : null}
        </View>
      </Panel>
      {!data.txs.length ? <T muted>No transactions found for this wallet.</T> : null}
      {cards.map(({ tx, card }, i) => {
        const d = dayLabel(card.timestamp)
        const header = i === 0 || dayLabel(cards[i - 1].card.timestamp) !== d ? <T bold muted size={13} style={{ marginBottom: 8 }}>{d}</T> : null
        return (
          <View key={tx.signature}>
            {header}
            <Card card={card} onAddr={onAddr} />
          </View>
        )
      })}
      {data.next ? (
        <Btn
          kind="ghost"
          title={more === 'busy' ? 'Loading…' : more !== 'idle' ? more : 'Load older'}
          busy={more === 'busy'}
          onPress={async () => {
            setMore('busy')
            try {
              const page = (await api.wallet(address, data.next)).history
              await enrichTokens(page.txs)
              setData((cur) => (cur ? { ...cur, txs: cur.txs.concat(page.txs), next: page.next } : cur))
              setMore('idle')
            } catch (e) {
              setMore(friendly(e))
            }
          }}
        />
      ) : null}
    </>
  )
}

function TxView({ sig, onAddr }: { sig: string; onAddr: (a: string) => void }) {
  const [tx, setTx] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const [, bump] = useState(0)
  const load = useCallback(async () => {
    setErr(null)
    setTx(null)
    try {
      const x = await api.tx(sig)
      await enrichTokens([x])
      setTx(x)
      const viewer = pickPerspective(x)
      if (await labelNames([viewer, ...factAddresses(explainTransaction(x, { viewer, signatureOnly: true }))])) bump((n) => n + 1)
    } catch (e) {
      setErr(friendly(e))
    }
  }, [sig])
  useEffect(() => {
    load()
  }, [load])
  if (err) return <ErrorState message={err} onRetry={load} />
  if (!tx) return <Panel><Skeleton lines={3} /></Panel>
  const viewer = pickPerspective(tx)
  const card = explainTransaction(tx, { viewer, signatureOnly: true })
  return (
    <>
      <T muted size={13} style={{ marginBottom: 8 }}>
        Told from the point of view of <Text onPress={() => onAddr(viewer)} style={{ color: C.teal, fontFamily: F.mono }}>{names[viewer] || shortAddress(viewer)}</Text>, who signed it.
      </T>
      <Card card={card} onAddr={onAddr} />
    </>
  )
}

export default function SeekerScan() {
  const params = useLocalSearchParams<{ q?: string }>()
  const [q, setQ] = useState('')
  const [stack, setStack] = useState<View_[]>([{ kind: 'home' }])
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<string[]>([])
  const scroll = useRef<any>(null)
  const view = stack[stack.length - 1]
  const push = (v: View_) => {
    setStack((s) => [...s, v])
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  const go = useCallback(async (raw: string) => {
    setErr(null)
    const d: any = detectQuery(raw)
    if (d.kind === 'empty') return
    if (d.kind === 'invalid') return setErr("That isn't a wallet address, a transaction signature or a .skr name.")
    // Remember searched wallets and .skr names on this device (not transaction signatures).
    if (d.kind === 'wallet' || d.kind === 'skr') rememberSearch(d.kind === 'skr' ? d.name : d.address).then(setSaved)
    if (d.kind === 'wallet') return push({ kind: 'wallet', address: d.address })
    if (d.kind === 'signature') return push({ kind: 'tx', sig: d.signature })
    setBusy(true)
    try {
      const owner = await api.resolve(d.name)
      if (!owner) setErr(`${d.name} isn't registered yet, or it couldn't be found on AllDomains.`)
      else {
        names[owner] = d.name
        push({ kind: 'wallet', address: owner, name: d.name })
      }
    } catch (e) {
      setErr(friendly(e))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (params.q) {
      setQ(params.q)
      go(params.q)
    }
  }, [params.q, go])

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        setStack((s) => s.slice(0, -1))
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [stack.length])

  useEffect(() => onSavedSearches(setSaved), [])
  useFocusEffect(
    useCallback(() => {
      getSavedSearches().then(setSaved)
    }, []),
  )

  const onAddr = (a: string) => push({ kind: 'wallet', address: a })
  return (
    <Screen scrollRef={scroll} title={view.kind === 'home' ? 'Every transaction, in plain words.' : undefined}>
      {view.kind === 'home' ? <T muted style={{ marginTop: 6, marginBottom: 14 }}>Paste a wallet, a transaction or a .skr name. SeekerScan reads it from Solana and tells you what happened.</T> : null}
      <SearchBar value={q} onChange={setQ} onSubmit={() => go(q)} placeholder="Wallet, transaction or name.skr" busy={busy} />
      {stack.length > 1 ? (
        <Pressable onPress={() => setStack((s) => s.slice(0, -1))} style={{ marginBottom: 10 }} accessibilityRole="button">
          <T color={C.teal}>‹ Back</T>
        </Pressable>
      ) : null}
      {err ? <ErrorState message={err} /> : null}
      {view.kind === 'home' ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {saved.map((v) => (
              <Chip key={v} label={savedLabel(v)} onPress={() => { setQ(v); go(v) }} />
            ))}
            <Chip label="A Solana Mobile burn" onPress={() => { setQ(SAMPLE_BURN); go(SAMPLE_BURN) }} />
            {saved.length ? <Chip label="Clear" cue={null} onPress={() => clearSavedSearches()} /> : null}
          </View>
          <Panel style={{ marginTop: 8 }}>
            <T bold>Where explanations come from</T>
            <T muted size={13} style={{ marginTop: 6 }}>Helius parsed transactions, program logs, our verified program list, AllDomains for .skr names and Jupiter&apos;s verified token list. Anything else is marked Best guess; tap the tag to see why.</T>
          </Panel>
        </>
      ) : view.kind === 'wallet' ? (
        <WalletView key={view.address} address={view.address} name={view.name} onAddr={onAddr} />
      ) : (
        <TxView key={view.sig} sig={view.sig} onAddr={onAddr} />
      )}
    </Screen>
  )
}
