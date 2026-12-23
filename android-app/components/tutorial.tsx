import React, { useEffect, useState } from 'react'
import { C } from '@/lib/theme'
import { Modal, Pressable, View } from 'react-native'
import { store } from '@/lib/store'
import { Btn, Display, T } from '@/ui/kit'

const STEPS = [
  {
    title: 'What you\'re looking at',
    body: 'Your name, wallet and picture on the front. Stamps and trophies come only from Solana: a Seeker Genesis Token, a .skr name, SKR held or staked. Drag to spin, tap to flip.',
  },
  {
    title: 'Where this comes from',
    body: 'Names and pictures come from AllDomains. Balances and the Genesis Token check come from Solana. Browsing never asks you to connect or sign. Use View on Solscan to check any fact.',
  },
  {
    title: 'Edit your Passport',
    body: 'Own the name? Tap Edit Passport, connect your wallet (Seed Vault), change your picture or links, and check the deposit and fee. Your wallet signs only what you approve. SKR.site never moves funds.',
  },
  {
    title: 'If something looks off',
    body: 'Unclaimed: no owner yet. No picture: you see the SKR raven. Lookup busy: tap Try again. SeekerScan explains any wallet or transaction in plain words.',
  },
]

export function Tutorial({ auto }: { auto?: boolean }) {
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!auto) return
    store.tutorialSeen().then((seen) => {
      if (!seen) setOpen(true)
    })
  }, [auto])
  const close = () => {
    setOpen(false)
    setI(0)
    store.setTutorialSeen()
  }
  const step = STEPS[i]
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="How this works" onPress={() => setOpen(true)} style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
        <T bold color={C.teal}>?</T>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end', padding: 14 }}>
          <View style={{ backgroundColor: C.panel, borderRadius: 20, borderWidth: 1, borderColor: C.line, padding: 20, gap: 12 }}>
            <T mono size={12} color={C.teal}>{i + 1} OF {STEPS.length}</T>
            <Display size={24}>{step.title}</Display>
            <T style={{ lineHeight: 22 }}>{step.body}</T>
            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 4 }}>
              {STEPS.map((_, k) => <View key={k} style={{ height: 4, flex: 1, borderRadius: 2, backgroundColor: k <= i ? C.teal : C.line }} />)}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn kind="ghost" title={i === 0 ? 'Skip' : 'Back'} onPress={() => (i === 0 ? close() : setI(i - 1))} style={{ flex: 1 }} />
              <Btn title={i === STEPS.length - 1 ? 'Got it' : 'Next'} onPress={() => (i === STEPS.length - 1 ? close() : setI(i + 1))} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}
