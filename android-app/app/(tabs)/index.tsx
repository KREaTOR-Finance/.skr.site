import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { api, friendly } from '@/lib/api'
import { ago, clock, countdown, secs, short, skr, skrShort, solscanAcct, solscanTx } from '@/lib/format'
import { C } from '@/lib/theme'
import { Acc, Btn, Chip, ErrorState, H2, LinkText, Note, open, Panel, SearchBar, Skeleton, Tag, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { Tutorial } from '@/components/tutorial'
import { formatRaw, shortAddress } from '@/lib/seekerscan/format'
import { BURN_SOURCES, BURN_WALLET } from '@/lib/seekerscan/burn'

type Kind = 'stake' | 'unstake' | 'withdraw' | 'cancel'
const KIND_LABEL: Record<Kind, string> = { stake: 'Staked', unstake: 'Exit started', withdraw: 'Withdrew', cancel: 'Exit cancelled' }

function Who({ wallet, name }: { wallet: string; name: string | null }) {
  return name ? (
    <LinkText onPress={() => router.navigate({ pathname: '/passport', params: { name } })}>{name}</LinkText>
  ) : (
    <LinkText url={solscanAcct(wallet)}>{short(wallet)}</LinkText>
  )
}

function Receipt({ sig, account }: { sig: string | null; account: string }) {
  return sig ? <LinkText size={12.5} url={solscanTx(sig)}>View on Solscan</LinkText> : <LinkText size={12.5} url={solscanAcct(account)}>Account on Solscan</LinkText>
}

function Stat({ label, value, acc, sub }: { label: string; value: string; acc: 'exact' | 'estimated' | 'unavailable'; sub?: string }) {
  return (
    <View style={{ width: '48%', backgroundColor: C.panel2, borderRadius: 12, padding: 12, marginBottom: 10, gap: 4 }}>
      <T muted size={11.5}>{label}</T>
      <T mono bold size={17}>{value}</T>
      {sub ? <T muted size={11}>{sub}</T> : null}
      <Acc v={acc} />
    </View>
  )
}

function Src({ children }: React.PropsWithChildren) {
  return <T muted size={11.5} style={{ marginTop: 12, lineHeight: 17 }}>{children}</T>
}

function VaultArt({ pct }: { pct: number | null }) {
  const level = pct === null ? 0.5 : Math.min(1, Math.max(0, pct / 100))
  const h = level * 72
  return (
    <Svg width={92} height={92} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id="ch" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#e8e8e8" />
          <Stop offset={0.5} stopColor="#7d817f" />
          <Stop offset="1" stopColor="#bebebe" />
        </LinearGradient>
      </Defs>
      <Circle cx={50} cy={50} r={40} fill="#0f1312" />
      <Rect x={14} y={86 - h} width={72} height={h} fill={C.teal} opacity={0.55} rx={4} />
      <Circle cx={50} cy={50} r={44} fill="none" stroke="url(#ch)" strokeWidth={3} />
      <Circle cx={50} cy={50} r={48} fill="none" stroke={C.teal} strokeOpacity={0.5} strokeWidth={0.8} strokeDasharray="2 10" />
    </Svg>
  )
}

function BuyBurn() {
  const [m, setM] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => {
    setErr(null)
    api.burn().then(setM).catch((e) => setErr(friendly(e)))
  }, [])
  useEffect(load, [load])
  const skrText = (raw: bigint | string, f = 2) => `${formatRaw(BigInt(raw) + 5n * 10n ** BigInt(5 - f), 6, { maxFraction: f })} SKR`
  if (err) return <ErrorState message={err} onRetry={load} />
  return (
    <Panel>
      <H2 right={<Tag text="OFFICIAL PROGRAM" color={C.teal} />}>Buy &amp; Burn</H2>
      {!m ? (
        <Skeleton />
      ) : (
        <>
          <T muted size={13.5}>Every day, Solana Mobile uses part of its validator and Seed Vault Wallet revenue to buy SKR on the open market and burn it. <LinkText url={BURN_SOURCES.announcement}>Source: Solana Mobile</LinkText></T>
          <View style={{ marginVertical: 12 }}>
            <T muted size={12}>Total burned</T>
            <T mono bold size={24} color={C.teal}>{skrText(m.total)}</T>
            <T muted size={12}>{m.percent} of the 10 billion SKR initial supply · <T size={12} color={C.teal}>exact</T></T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Stat label="Last burn" value={skrText(m.last.raw, 0)} acc="exact" sub={`${clock(m.last.time)} · ${ago(m.last.time)}`} />
            <Stat label="Burns so far" value={String(m.count)} acc="exact" sub={`since ${clock(m.first.time).replace(/, .*$/, '')}`} />
            {m.supplyRaw ? <Stat label="SKR supply now" value={formatRaw(m.supplyRaw, 6, { maxFraction: 0 })} acc="exact" sub="read from the token itself" /> : null}
            <Stat label="Spent on buys" value={`${formatRaw(m.spent.usdcRaw, 6, { maxFraction: 0 })} USDC`} acc="estimated" sub={`through ${clock(m.spent.asOf).replace(/, .*$/, '')}, ${m.spent.buys} buys`} />
          </View>
          <T muted size={11.5}>Best guess: USDC spent is added up from the wallet that pays for each purchase ({shortAddress(m.spent.funder)}). Solana Mobile hasn&apos;t published that wallet, so we can&apos;t confirm it&apos;s theirs.</T>
          <T bold size={14} style={{ marginTop: 14, marginBottom: 6 }}>Recent burns</T>
          {m.recent.slice(0, 5).map((b: any) => (
            <View key={b.sig} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
              <T size={13.5}>The official wallet burned <T mono size={13.5}>{skrText(b.raw, 0)}</T></T>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <T muted size={12}>{clock(b.time)} · {ago(b.time)}</T>
                <LinkText size={12.5} url={solscanTx(b.sig)}>View on Solscan</LinkText>
              </View>
            </View>
          ))}
          <Src>
            Each burn is a plain SPL Token burn signed by the official wallet <LinkText size={11.5} url={solscanAcct(BURN_WALLET)}>{shortAddress(BURN_WALLET)}</LinkText> and tagged with the memo &quot;Solana Mobile burn&quot;. History up to {clock(m.snapshotAsOf)} is saved; newer burns are read live{m.liveError ? ' (live read failed just now, so newer burns may be missing)' : ''}. <LinkText size={11.5} url={BURN_SOURCES.dashboard}>Solana Mobile&apos;s own dashboard</LinkText>
          </Src>
        </>
      )}
    </Panel>
  )
}

function Staked({ d }: { d: any }) {
  const v = d.vault
  const pct = v.supply ? (v.vaultBalance / v.supply) * 100 : null
  const bands = [
    { k: 'Ready to withdraw', n: v.horizon.ready },
    { k: 'Unlocks in 6h', n: v.horizon.next6h },
    { k: '6–12h', n: v.horizon.next12h },
    { k: '12–24h', n: v.horizon.next24h },
    { k: '24–48h', n: v.horizon.next48h },
  ]
  const maxBand = Math.max(1, ...bands.map((b) => b.n))
  const t = d.flow.trend
  return (
    <Panel>
      <H2 right={`as of ${clock(d.at)}${d.stale ? ' · refreshing' : ''}`}>Staked</H2>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 }}>
        <VaultArt pct={pct} />
        <View style={{ flex: 1, gap: 3 }}>
          <T muted size={12}>Total staked</T>
          <T mono bold size={26}>{skrShort(v.totalStaked)} <T muted size={14}>SKR</T></T>
          <T mono muted size={11.5}>{skr(v.totalStaked)} SKR</T>
          <Acc v="exact" />
          {pct !== null ? <T muted size={12}>{pct.toFixed(1)}% of SKR supply is staked</T> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Stat label="Stakers" value={skr(v.stakers)} acc="exact" />
        <Stat label="Share price" value={v.sharePrice.toFixed(4)} acc="exact" />
        <Stat label="Exits started, 24h" value={skrShort(t.exitsStarted)} sub={`${t.exitsCount} exits`} acc="exact" />
        <Stat label="Waiting to leave" value={skrShort(v.pending)} acc="exact" />
        <Stat label={`Staked since ${clock(d.flow.since)}`} value={`+${skrShort(t.staked)}`} sub={`moves of ${skrShort(d.flow.minSkr)}+`} acc="estimated" />
        <Stat label={`Withdrawn since ${clock(d.flow.since)}`} value={`−${skrShort(t.withdrawn)}`} sub={`moves of ${skrShort(d.flow.minSkr)}+`} acc="estimated" />
      </View>
      <T bold size={14} style={{ marginTop: 6 }}>48-hour exit queue</T>
      <Note>After an unstake, SKR waits {Math.round(v.cooldownSeconds / 3600)} hours before it can be withdrawn. Read straight from every stake account, so this is complete.</Note>
      <View style={{ marginTop: 8, gap: 6 }}>
        {bands.map((b) => (
          <View key={b.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T muted size={12} style={{ width: 112 }}>{b.k}</T>
            <View style={{ flex: 1, height: 8, backgroundColor: '#1b2120', borderRadius: 4 }}>
              <View style={{ width: `${Math.max(2, (b.n / maxBand) * 100)}%`, height: 8, backgroundColor: C.teal, borderRadius: 4 }} />
            </View>
            <T mono size={12} style={{ width: 64, textAlign: 'right' }}>{skrShort(b.n)}</T>
          </View>
        ))}
      </View>
      {v.queue.slice(0, 6).map((q: any) => (
        <View key={q.position + q.startedAt} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line, marginTop: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Who wallet={q.wallet} name={q.name} />
            <T mono bold size={13}>{skr(q.amount)} SKR</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <T muted size={12}>{countdown(q.unlockAt)}</T>
            <Receipt sig={q.sig} account={q.position} />
          </View>
        </View>
      ))}
      <Src>
        Source: the SKR staking program addresses published in <LinkText size={11.5} url={d.sources.docs}>Solana Mobile&apos;s SKR docs</LinkText> (<LinkText size={11.5} url={solscanAcct(d.sources.stakingProgram)}>program</LinkText>, <LinkText size={11.5} url={solscanAcct(d.sources.stakeConfig)}>config</LinkText>, <LinkText size={11.5} url={solscanAcct(d.sources.stakeVault)}>stake vault</LinkText>). Totals and the queue are exact reads of {skr(v.positions)} stake accounts. Stakes and withdrawals in the figures above are estimated from changes between our 15-minute scans.
      </Src>
    </Panel>
  )
}

const SIZES = [
  { k: '10K+', n: 10_000 },
  { k: '100K+', n: 100_000 },
  { k: '1M+', n: 1_000_000 },
]

function FlowRow({ i, pinned }: { i: any; pinned?: boolean }) {
  return (
    <View style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={13} color={pinned ? C.teal : C.muted}>{pinned ? 'Biggest move today · ' : ''}{KIND_LABEL[i.kind as Kind]}</T>
        <T mono bold size={13.5}>{i.kind === 'stake' ? '+' : i.kind === 'withdraw' ? '−' : ''}{skr(i.amount)} SKR</T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 3 }}>
        <Who wallet={i.wallet} name={i.name} />
        <T muted size={12}>{ago(i.at)}</T>
        <Acc v={i.accuracy} />
        {i.unlockAt ? <T muted size={12}>{countdown(i.unlockAt)}</T> : null}
        <Receipt sig={i.sig} account={i.position} />
      </View>
    </View>
  )
}

function Activity({ d }: { d: any }) {
  const [kinds, setKinds] = useState<Set<Kind>>(new Set(['stake', 'unstake', 'withdraw', 'cancel']))
  const [min, setMin] = useState(10_000)
  const [more, setMore] = useState(false)
  const items = useMemo(() => d.flow.items.filter((i: any) => kinds.has(i.kind) && i.amount >= min), [d, kinds, min])
  const toggle = (k: Kind) =>
    setKinds((s) => {
      const n = new Set(s)
      if (n.has(k) && n.size > 1) n.delete(k)
      else n.add(k)
      return n
    })
  return (
    <Panel>
      <H2 right={`${items.length} moves`}>Activity</H2>
      <Note>Recent stakes, exits and withdrawals of {skr(d.flow.minSkr)} SKR or more, newest first.</Note>
      {d.flow.biggest ? <FlowRow i={d.flow.biggest} pinned /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <Chip key={k} label={KIND_LABEL[k]} on={kinds.has(k)} onPress={() => toggle(k)} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {SIZES.map((s) => <Chip key={s.k} label={s.k} on={min === s.n} onPress={() => setMin(s.n)} />)}
      </View>
      {items.length ? items.slice(0, more ? 80 : 12).map((i: any) => <FlowRow key={`${i.sig || i.position}:${i.kind}:${i.at}`} i={i} />) : <T muted>No moves match these filters yet.</T>}
      {items.length > 12 && !more ? <Btn kind="ghost" title="Show more" onPress={() => setMore(true)} style={{ marginTop: 8 }} /> : null}
      <Src>
        Coverage: exits from the last 48 hours are complete (read from the stake accounts). Stakes, withdrawals and cancels are seen from {clock(d.flow.since)}, by comparing our 15-minute scans; the largest ones get their receipt fetched, which makes them exact. Partial coverage: moves under {skr(d.flow.minSkr)} SKR are not listed.
      </Src>
    </Panel>
  )
}

function Leaderboard({ d }: { d: any }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [more, setMore] = useState(false)
  const search = async () => {
    const v = q.trim()
    if (!v) return
    setBusy(true)
    setRes(null)
    try {
      setRes(await api.staker(v))
    } catch (e) {
      setRes({ found: false, message: friendly(e) })
    } finally {
      setBusy(false)
    }
  }
  const tr = d.top.treasury
  return (
    <Panel>
      <H2 right={`${skr(d.top.people)} people`}>Leaderboard</H2>
      <SearchBar value={q} onChange={setQ} onSubmit={search} placeholder="Find a .skr name or wallet" busy={busy} />
      {res ? (
        <View style={{ backgroundColor: C.panel2, padding: 12, borderRadius: 12, marginBottom: 10 }}>
          {res.found ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Who wallet={res.wallet} name={res.name ?? null} />
                <T mono bold>{skr(res.staked)} SKR</T>
              </View>
              <T muted size={12.5}>
                {res.treasury ? 'Treasury-size wallet, set aside from the ranking' : res.rank ? `Rank ${skr(res.rank)} of ${skr(res.people)}` : 'Not ranked (no active stake)'}
                {res.weightPercent != null ? ` · ${res.weightPercent < 0.001 ? '<0.001' : res.weightPercent.toFixed(3)}% of staked SKR` : ''}
              </T>
              <Acc v="exact" />
            </>
          ) : (
            <T muted>{res.message || 'No stake found for that name or wallet.'}</T>
          )}
        </View>
      ) : null}
      {d.top.rows.slice(0, more ? 100 : 15).map((r: any) => (
        <View key={r.wallet} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }}>
          <T mono muted size={12} style={{ width: 28 }}>{r.rank}</T>
          <View style={{ flex: 1 }}>
            <Who wallet={r.wallet} name={r.name} />
          </View>
          <T mono bold size={13}>{skrShort(r.stake)}</T>
        </View>
      ))}
      {!more && d.top.rows.length > 15 ? <Btn kind="ghost" title="Show top 100" onPress={() => setMore(true)} style={{ marginTop: 8 }} /> : null}
      <Src>
        Our rule, not a Solana Mobile one: wallets with {skrShort(tr.minSkr)} SKR or more staked are set aside so this list shows individual holders. That is {tr.count} wallets holding {skrShort(tr.amount)} SKR. Stakes are exact reads of each stake account, valued at the current share price.
      </Src>
    </Panel>
  )
}

function Guardians({ d }: { d: any }) {
  const g = d.guardians
  const [more, setMore] = useState(false)
  return (
    <Panel>
      <H2 right={`${g.today.votes} votes · 24h`}>Guardian Votes</H2>
      <Note>Guardians review each dApp Store release and vote onchain to approve or reject it. These are the latest votes, read from the Solana Mobile Guardians program.</Note>
      {g.guardians.map((x: any) => (
        <View key={x.key} style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 4, marginTop: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <LinkText url={solscanAcct(x.key)}>{x.name ?? short(x.key)}</LinkText>
            {x.confidence === 'guess' ? <Tag text="BEST GUESS" /> : null}
            {x.confidence === 'official' ? <Tag text="OFFICIAL SOURCE" color={C.teal} /> : null}
            <T mono muted size={12}>{x.votes24h} votes</T>
          </View>
          <T size={12.5}>
            <T size={12.5} color={C.ok}>{x.approvals24h} approve</T> · <T size={12.5} color={C.bad}>{x.rejections24h} reject</T> · median {secs(x.medianSeconds24h)} after request
          </T>
          <T muted size={12}>{x.how}</T>
          {(x.sources ?? []).map((s: any) => <LinkText key={s.url} size={12} url={s.url}>{s.label}</LinkText>)}
        </View>
      ))}
      <T bold size={14} style={{ marginTop: 10 }}>Releases in the last 24 hours</T>
      {g.releases.length ? (
        g.releases.slice(0, more ? 30 : 8).map((r: any) => (
          <View key={r.release} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line, marginTop: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <LinkText url={solscanAcct(r.app)}>{r.name ?? short(r.app)}</LinkText>
              </View>
              <T mono muted size={12}>v{r.versionCode} </T>
              <T mono size={12.5} color={r.approvals > r.rejections ? C.ok : r.rejections > r.approvals ? C.bad : C.muted}>{r.approvals} ✓ · {r.rejections} ✗</T>
            </View>
            {r.votes.map((v: any) => (
              <Pressable key={v.sig} onPress={() => open(solscanTx(v.sig))} style={{ flexDirection: 'row', gap: 8, marginTop: 3 }}>
                <T size={12} style={{ flex: 1 }}>{v.who}{v.confidence === 'guess' ? ' · Best guess' : ''}</T>
                <T size={12} color={v.approve ? C.ok : C.bad}>{v.approve ? 'approve' : 'reject'}</T>
                <T mono muted size={12}>{v.seconds !== null ? `+${secs(v.seconds)}` : clock(v.at)}</T>
              </Pressable>
            ))}
          </View>
        ))
      ) : (
        <T muted>No release votes in the last 24 hours.</T>
      )}
      {!more && g.releases.length > 8 ? <Btn kind="ghost" title={`Show all ${g.releases.length}`} onPress={() => setMore(true)} style={{ marginTop: 8 }} /> : null}
      <Src>
        Source: the <LinkText size={11.5} url={solscanAcct(d.sources.guardiansProgram)}>Solana Mobile Guardians program</LinkText> named in <LinkText size={11.5} url={d.sources.guardiansPost}>Solana Mobile&apos;s announcement</LinkText>, plus its <LinkText size={11.5} url={solscanAcct(d.sources.guardiansConfig)}>config account</LinkText>. Votes and times are exact reads by SKR.site. Coverage from {clock(g.since)}. Guardian review is not a guarantee that an app is safe.
      </Src>
    </Panel>
  )
}

export default function Ecosystem() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [key, setKey] = useState(0)
  const load = useCallback(async () => {
    setErr(null)
    try {
      setD(await api.ecosystem())
    } catch (e) {
      setErr(friendly(e))
    }
  }, [])
  useEffect(() => {
    load()
    const t = setInterval(load, 5 * 60_000)
    return () => clearInterval(t)
  }, [load])
  const refresh = async () => {
    setRefreshing(true)
    setKey((k) => k + 1)
    await load()
    setRefreshing(false)
  }
  return (
    <Screen title="Seeker Ecosystem" lede="SKR staking, buy & burn and Guardian votes, read from Solana. Each number says whether it's exact or estimated." onRefresh={refresh} refreshing={refreshing} header={<Tutorial auto />}>
      <BuyBurn key={`bb${key}`} />
      {err && !d ? (
        <ErrorState message={err} onRetry={load} />
      ) : !d ? (
        ['Staked', 'Activity', 'Leaderboard', 'Guardian Votes'].map((h) => (
          <Panel key={h}>
            <H2>{h}</H2>
            <Skeleton />
          </Panel>
        ))
      ) : (
        <>
          <Staked d={d} />
          <Activity d={d} />
          <Leaderboard d={d} />
          <Guardians d={d} />
        </>
      )}
    </Screen>
  )
}
