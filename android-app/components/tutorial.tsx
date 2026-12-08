import React, { useEffect, useState } from 'react'
import { C } from '@/lib/theme'
import { Modal, Pressable, View } from 'react-native'
import { store } from '@/lib/store'
import { Btn, Display, T } from '@/ui/kit'

const STEPS = [
  {
    title: 'Welcome to SKR.site',
    body: 'An independent Seeker companion that reads Solana for you. Three tabs: Ecosystem for SKR staking, buy & burn and Guardian votes; SeekerScan to explain any wallet or transaction in plain words; and Passport, a card for any .skr name.',
  },
  {
    title: 'Exact or estimated',
    body: 'Every number is read from Solana through skr.site and says whether it is exact or estimated, with its source. Anything that leans on a guess is marked Best guess. Tap View on Solscan to check the same facts on an explorer.',
  },
  {
    title: 'Your Passport',
    body: 'Search a .skr name to see its 3D Passport. Drag the card to spin it, tap to flip. Stamps land on the back and trophies fill the shelf, earned only from on-chain facts like holding a Seeker Genesis Token or staking SKR. Socials and the picture come from the name\'s AllDomains records. Sound and haptics can be switched off in Settings.',
  },
  {
    title: 'Editing is yours alone',
    body: 'Only the wallet that owns a name can edit its picture and socials. You connect with Seed Vault, see a plain summary of what changes and the exact SOL deposit and fee, then approve in your wallet. Only AllDomains record updates for your own name can be signed. Nothing is sent to anyone: only a small record deposit (kept in the record on Solana) and the network fee, and SKR.site never holds keys.',
  },
  {
    title: 'Browsing is read-only',
    body: 'Looking things up never connects a wallet or asks for a signature. SKR.site will never ask for your seed phrase. If something looks off you get a retry button, not a raw error. Tap ? any time to see this again.',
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
