// Edit Passport: picture and social records for a .skr name you own.
// Flow: fill in -> skr.site builds an unsigned transaction and dry-runs it on mainnet -> this app
// re-checks it against the allowlist and shows a plain summary -> you approve in your wallet.
import React, { useCallback, useEffect, useState } from 'react'
import { cue } from '@/lib/feedback'
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Buffer } from 'buffer'
import { VersionedTransaction } from '@solana/web3.js'
import { api, friendly, type PrepareResult } from '@/lib/api'
import { sol } from '@/lib/format'
import { guardPassportEdit } from '@/lib/passportEdit/guard'
import { EDITABLE_RECORDS, RECORD_LABEL, normalizeRecordInput, type EditableRecord } from '@/lib/passportEdit/records'
import { store } from '@/lib/store'
import { C, F } from '@/lib/theme'
import { signAndSendEdit, walletMessage } from '@/lib/wallet'
import { Btn, Display, ErrorState, H2, LinkText, Panel, Skeleton, T } from '@/ui/kit'

const HINT: Record<EditableRecord, string> = {
  Pic: 'https://… image, or ipfs:// / ar://',
  Twitter: 'username, without @',
  Github: 'username',
  Telegram: 'username',
  Discord: 'username',
  Email: 'you@example.com',
  Url: 'https://linktr.ee/you (profile links only)',
}

type Stage = { k: 'form' } | { k: 'review'; p: PrepareResult } | { k: 'signing'; p: PrepareResult } | { k: 'sent'; sig: string; p: PrepareResult } | { k: 'done'; sig: string } | { k: 'failed'; sig?: string; msg: string }

export default function Edit() {
  const { name, owner } = useLocalSearchParams<{ name: string; owner: string }>()
  const [current, setCurrent] = useState<Partial<Record<EditableRecord, string>> | null>(null)
  const [values, setValues] = useState<Partial<Record<EditableRecord, string>>>({})
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>({ k: 'form' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoadErr(null)
    try {
      const v = await api.passport(name)
      if (v.owner !== owner) throw new Error(`The owner of ${name}.skr changed. Go back and connect again.`)
      setCurrent(v.records as any)
      setValues({ ...(v.records as any) })
    } catch (e) {
      setLoadErr(friendly(e))
    }
  }, [name, owner])
  useEffect(() => {
    load()
  }, [load])

  const changes = EDITABLE_RECORDS.filter((r) => (values[r] ?? '').trim() !== (current?.[r] ?? '').trim()).map((r) => ({ record: r, value: (values[r] ?? '').trim() }))
  const fieldErr = (r: EditableRecord) => {
    const v = values[r] ?? ''
    if (v.trim() === (current?.[r] ?? '').trim()) return null
    const c = normalizeRecordInput(r, v)
    return c.ok ? null : c.error
  }
  const invalid = EDITABLE_RECORDS.some((r) => fieldErr(r))

  const review = async () => {
    setErr(null)
    setBusy(true)
    try {
      const p = await api.prepareEdit({ name, wallet: owner, changes })
      // Re-check the exact bytes here, on the phone, before showing anything to sign.
      const tx = VersionedTransaction.deserialize(Buffer.from(p.transaction, 'base64'))
      const report = guardPassportEdit(tx, owner, name)
      const same = report.writes.length === p.writes.length && report.writes.every((w) => p.writes.some((x) => x.record === w.record && x.to === w.value && x.create === w.create))
      if (!same) throw new Error("The transaction didn't match the summary, so it was refused. Nothing was signed.")
      cue('toggle')
      setStage({ k: 'review', p })
    } catch (e) {
      cue('error')
      setErr((e as Error)?.name === 'GuardError' ? `Refused by the safety check: ${(e as Error).message}` : friendly(e))
    } finally {
      setBusy(false)
    }
  }

  const sign = async (p: PrepareResult) => {
    setErr(null)
    setStage({ k: 'signing', p })
    try {
      const sig = await signAndSendEdit(p.transaction, owner, name, p.contextSlot)
      await store.setWallet(owner)
      cue('success')
      setStage({ k: 'sent', sig, p })
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 2000))
        try {
          const s = await api.editStatus(sig)
          if (s.failed) return (cue('error'), setStage({ k: 'failed', sig, msg: 'Solana rejected the transaction. Your records did not change (only the network fee may have been charged).' }))
          if (s.confirmed) return (cue('success'), setStage({ k: 'done', sig }))
        } catch {
          // keep polling
        }
      }
      cue('error')
      setStage({ k: 'failed', sig, msg: "We couldn't confirm it yet. Check it on Solscan; if it went through, your Passport will show the change shortly." })
    } catch (e) {
      const m = walletMessage(e)
      cue('error')
      setStage({ k: 'review', p })
      setErr(/blockhash|expired/i.test(String((e as Error)?.message)) ? 'That took too long and the transaction expired. Tap Back and review again. Nothing was signed.' : m)
    }
  }

  if (loadErr) return <View style={{ flex: 1, padding: 16, backgroundColor: 'transparent' }}><ErrorState message={loadErr} onRetry={load} /></View>
  if (!current) return <View style={{ flex: 1, padding: 16, backgroundColor: 'transparent' }}><Panel><Skeleton lines={5} /></Panel></View>

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'transparent' }} behavior="height">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Display size={24}>{name}.skr</Display>
        <T muted size={13} style={{ marginBottom: 12 }}>Owner {owner.slice(0, 4)}…{owner.slice(-4)} · connected</T>

        {stage.k === 'form' ? (
          <>
            {EDITABLE_RECORDS.map((r) => (
              <View key={r} style={{ marginBottom: 12 }}>
                <T bold size={13.5}>{RECORD_LABEL[r]}</T>
                <TextInput
                  value={values[r] ?? ''}
                  onChangeText={(v) => setValues((s) => ({ ...s, [r]: v }))}
                  placeholder={HINT[r]}
                  placeholderTextColor={C.dim}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType={r === 'Email' ? 'email-address' : r === 'Pic' || r === 'Url' ? 'url' : 'default'}
                  style={{ color: C.text, fontFamily: F.mono, fontSize: 14, backgroundColor: C.panel, borderColor: fieldErr(r) ? C.bad : C.line, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 4 }}
                  accessibilityLabel={RECORD_LABEL[r]}
                />
                {fieldErr(r) ? <T size={12} color={C.bad}>{fieldErr(r)}</T> : null}
              </View>
            ))}
            <T muted size={12} style={{ marginBottom: 12 }}>Leave a field empty to clear that record. A new record needs a small SOL deposit that stays in the record account on Solana; you&apos;ll see the exact amount before you approve.</T>
            {err ? <T color={C.warn} style={{ marginBottom: 10 }}>{err}</T> : null}
            <Btn title={changes.length ? `Review ${changes.length} change${changes.length === 1 ? '' : 's'}` : 'No changes yet'} disabled={!changes.length || invalid} busy={busy} onPress={review} />
          </>
        ) : null}

        {stage.k === 'review' || stage.k === 'signing' ? (
          <>
            <Panel>
              <T mono size={11} color={C.teal} style={{ letterSpacing: 1.6 }}>TRANSACTION</T>
              <H2>Passport edit</H2>
              {stage.p.writes.map((w) => (
                <View key={w.record} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
                  <T bold size={14}>{w.label}{w.create ? ' · new record' : ''}</T>
                  {w.from ? <T mono muted size={12.5}>from: {w.from}</T> : null}
                  <T mono size={13} color={w.to ? C.teal : C.warn}>{w.to ? `to: ${w.to}` : 'cleared'}</T>
                </View>
              ))}
              <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, marginTop: 4, gap: 4 }}>
                <T size={13.5}>Record deposit: <T mono size={13.5}>{sol(stage.p.rentLamports, 9)} SOL</T></T>
                <T muted size={12}>Small fee: Solana keeps a small deposit, called rent, in the record&apos;s own account so the record can stay on the chain. It is not paid to SKR.site or to anyone else. The network fee is the small cost of writing it. 0 if no new record is created.</T>
                <T size={13.5}>Network fee: <T mono size={13.5}>{sol(stage.p.feeLamports, 9)} SOL</T></T>
                <T bold size={14.5}>Total: <T mono bold size={14.5}>{sol(stage.p.totalLamports, 9)} SOL</T></T>
                <T muted size={12}>Your wallet has {sol(stage.p.walletLamports, 6)} SOL.</T>
              </View>
            </Panel>
            <Panel style={{ borderColor: C.teal + '66' }}>
              <T size={13.5}>✓ Only the AllDomains records listed above change for {name}.skr.</T>
              <T size={13.5}>✓ Nothing is sent to anyone. Apart from the record deposit and network fee above, no SOL or tokens leave your wallet. The transaction contains only AllDomains record instructions and a compute budget; this app checked every instruction.</T>
              <T size={13.5}>✓ It passed a dry run on Solana mainnet just now.</T>
              <T size={13.5}>✓ Your wallet signs; SKR.site never sees your keys.</T>
            </Panel>
            {err ? <T color={C.warn} style={{ marginBottom: 10 }}>{err}</T> : null}
            <Btn title={stage.k === 'signing' ? 'Waiting for your wallet…' : 'Approve in wallet'} busy={stage.k === 'signing'} cue="confirm" onPress={() => sign(stage.p)} />
            <Btn kind="ghost" title="Back" disabled={stage.k === 'signing'} onPress={() => { setErr(null); setStage({ k: 'form' }) }} style={{ marginTop: 10 }} />
          </>
        ) : null}

        {stage.k === 'sent' ? (
          <Panel>
            <H2>Sent</H2>
            <T muted>Waiting for Solana to confirm…</T>
            <Skeleton lines={1} />
            <LinkText url={`https://solscan.io/tx/${stage.sig}`}>View on Solscan ↗</LinkText>
          </Panel>
        ) : null}

        {stage.k === 'done' ? (
          <Panel>
            <H2>Done</H2>
            <T>Your Passport records are updated on Solana.</T>
            <View style={{ marginVertical: 10 }}>
              <LinkText url={`https://solscan.io/tx/${stage.sig}`}>View on Solscan ↗</LinkText>
            </View>
            <Btn title="Back to Passport" onPress={() => router.replace({ pathname: '/', params: { name: `${name}.skr`, refresh: String(Date.now()) } })} />
          </Panel>
        ) : null}

        {stage.k === 'failed' ? (
          <Panel>
            <H2>Not confirmed</H2>
            <T>{stage.msg}</T>
            {stage.sig ? <View style={{ marginVertical: 10 }}><LinkText url={`https://solscan.io/tx/${stage.sig}`}>View on Solscan ↗</LinkText></View> : null}
            <Btn kind="ghost" title="Back" onPress={() => setStage({ k: 'form' })} />
          </Panel>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
