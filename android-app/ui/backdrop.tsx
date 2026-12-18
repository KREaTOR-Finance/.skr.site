// App background: the raven flying through teal clouds, from the SeekerMigrate project
// (apps/mobile/assets/images/splash.brand.png), under a dark overlay so text stays readable.
// Screens are transparent so this shows through; panels and cards keep their own solid backgrounds.
import React, { PropsWithChildren } from 'react'
import { ImageBackground, StyleSheet, View } from 'react-native'
import { C } from '@/lib/theme'

export const BACKDROP_OVERLAY = 'rgba(6, 8, 8, 0.66)'

export function Backdrop({ children }: PropsWithChildren) {
  return (
    <ImageBackground source={require('@/assets/images/raven-clouds-bg.jpg')} resizeMode="cover" style={{ flex: 1, backgroundColor: C.bg }}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: BACKDROP_OVERLAY }]} />
      {children}
    </ImageBackground>
  )
}
