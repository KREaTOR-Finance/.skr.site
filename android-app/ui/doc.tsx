import React from 'react'
import { ScrollView, View } from 'react-native'
import { C } from '@/lib/theme'
import { Display, LinkText, T } from './kit'

export function Doc({ title, intro, sections, link }: { title: string; intro: string; sections: { h: string; items: string[] }[]; link: string }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}>
      <Display size={26}>{title}</Display>
      <T muted>{intro}</T>
      {sections.map((s) => (
        <View key={s.h} style={{ gap: 6, marginTop: 8 }}>
          <T bold size={16}>{s.h}</T>
          {s.items.map((i, k) => (
            <T key={k} size={14} style={{ lineHeight: 21 }}>• {i}</T>
          ))}
        </View>
      ))}
      <View style={{ marginTop: 12 }}>
        <LinkText url={link}>Also on skr.site ↗</LinkText>
      </View>
      <T muted size={12} style={{ marginTop: 12 }}>Independent, not affiliated with Solana Foundation or Solana Mobile.</T>
    </ScrollView>
  )
}
