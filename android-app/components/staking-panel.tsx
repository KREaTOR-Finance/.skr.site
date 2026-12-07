import React, { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { api, friendly } from '@/lib/api'
import { clock, countdown, skr, solscanAcct } from '@/lib/format'
import { C } from '@/lib/theme'
import { Acc, Btn, H2, LinkText, Panel, Skeleton, T } from '@/ui/kit'

function Cell({ k, v, acc }: { k: string; v: string; acc: 'exact' | 'estimated' | 'unavailable' }) {
  return (
    <View style={{ width: '48%', backgroundColor: C.panel2, borderRadius: 12, padding: 12, marginBottom: 10, gap: 3 }}>
      <T muted size={11.5}>{k}</T>
      <T mono bold size={16}>{v}</T>
      <Acc v={acc} />
    </View>
  )
}

export function StakingPanel({ wallet }: { wallet: string }) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(() => {
    setErr(null)
    setD(null)
    api.staker(wallet).then(setD).catch((e) => setErr(friendly(e)))
  }, [wallet])
  useEffect(load, [load])
  const [now] = useState(() => Date.now() / 1000)
  const days = d?.firstAt ? Math.floor((now - d.firstAt) / 86_400) : null
  return (
    <Panel>
      <H2>Staking</H2>
      {err ? (
        <>
          <T muted>Staking numbers couldn&apos;t be read right now. {err}</T>
          <Btn kind="ghost" title="Try again" onPress={load} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
        </>
      ) : !d ? (
        <Skeleton lines={2} />
      ) : !d.found ? (
        <T muted>{d.message || 'No stake found.'}</T>
      ) : !d.staked && !d.unstaking ? (
        <T muted>This wallet has no SKR staked right now. <T size={12} color={C.teal}>exact</T></T>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Cell k="Staked, SKR" v={skr(d.staked, d.staked < 1000 ? 2 : 0)} acc="exact" />
            <Cell k="Weight in the vault" v={d.weightPercent == null ? '—' : d.weightPercent < 0.0001 ? '<0.0001%' : `${d.weightPercent.toFixed(4)}%`} acc={d.weightPercent == null ? 'unavailable' : 'exact'} />
            <Cell k="Rank among people" v={d.treasury ? 'Treasury-size' : d.rank ? `${skr(d.rank)} of ${skr(d.people)}` : '—'} acc={d.treasury || d.rank ? 'exact' : 'unavailable'} />
            <Cell k="Days staked" v={days === null ? '—' : `${d.ageComplete ? '' : 'at least '}${skr(days)}`} acc={days === null ? 'unavailable' : d.ageComplete ? 'exact' : 'estimated'} />
          </View>
          {d.unstaking ? <T size={13}>{skr(d.unstaking, 2)} SKR is leaving the vault: {d.unlockAt ? `${countdown(d.unlockAt)} (unlocks ${clock(d.unlockAt)})` : 'unlock time unavailable'}.</T> : null}
          <T muted size={11.5} style={{ marginTop: 8 }}>
            Source: this wallet&apos;s stake account in the SKR staking program. Days staked count from the account&apos;s first transaction. Rank leaves out wallets with 50,000,000+ SKR staked (our leaderboard rule){d.snapshotAt ? ` and uses our snapshot from ${clock(d.snapshotAt)}` : ''}.{' '}
            {d.position ? <LinkText size={11.5} url={solscanAcct(d.position)}>View on Solscan</LinkText> : null}
          </T>
        </>
      )}
    </Panel>
  )
}
