import React, { PropsWithChildren } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { C } from '@/lib/theme'
import { Display, Footer, T } from './kit'

export function Screen({ title, lede, children, onRefresh, refreshing, scrollRef, header, onScroll }: PropsWithChildren<{ title?: string; lede?: string; onRefresh?: () => void; refreshing?: boolean; scrollRef?: any; header?: React.ReactNode; onScroll?: (y: number) => void }>) {
  const insets = useSafeAreaInsets()
  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: 'transparent' }}
      contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 24 }}
      keyboardShouldPersistTaps="handled"
      onScroll={onScroll ? (e) => onScroll(e.nativeEvent.contentOffset.y) : undefined}
      scrollEventThrottle={onScroll ? 100 : undefined}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={C.teal} colors={[C.teal]} progressBackgroundColor={C.panel} /> : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <T mono size={12} color={C.teal}>SKR.SITE</T>
        {header}
      </View>
      {title ? <Display>{title}</Display> : null}
      {lede ? <T muted style={{ marginTop: 6, marginBottom: 14 }}>{lede}</T> : null}
      {children}
      <Footer />
    </ScrollView>
  )
}
