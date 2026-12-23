import React, { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { api, friendly } from '@/lib/api'
import { ago, clock, solscanAcct, solscanTx } from '@/lib/format'
import { C } from '@/lib/theme'
import { Acc, ErrorState, H2, LinkText, Panel, Skeleton, Tag, T } from '@/ui/kit'
import { Screen } from '@/ui/screen'
import { formatRaw, shortAddress } from '@/lib/seekerscan/format'
import { BURN_SOURCES, BURN_WALLET } from '@/lib/seekerscan/burn'

// SKR buy & burn: our own page (kept from Ecosystem). Read from Solana; nothing else from the old Ecosystem tab.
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

export default function Burn() {
  return (
    <Screen title="SKR buy & burn" lede="Solana Mobile burns SKR every day. Counted on-chain.">
      <BuyBurn />
    </Screen>
  )
}
