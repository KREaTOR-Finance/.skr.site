import { useEffect } from 'react'
import { loadFeedbackPrefs, warmFeedback } from '@/lib/feedback'
import { loadMeetupPref } from '@/lib/meetups/prefs'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { useFonts } from 'expo-font'
import { Syne_700Bold, Syne_800ExtraBold } from '@expo-google-fonts/syne'
import { Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold } from '@expo-google-fonts/outfit'
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AppProviders } from '@/components/app-providers'
import { ErrorBoundary } from '@/components/error-boundary'
import { C, F } from '@/lib/theme'
import { Backdrop } from '@/ui/backdrop'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function RootLayout() {
  const [loaded, error] = useFonts({ Syne_700Bold, Syne_800ExtraBold, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, JetBrainsMono_400Regular, JetBrainsMono_700Bold })
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {})
  }, [loaded, error])
  useEffect(() => {
    loadFeedbackPrefs().then(() => setTimeout(warmFeedback, 1500))
    loadMeetupPref()
  }, [])
  if (!loaded && !error) return null
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <Backdrop>
      <SafeAreaProvider>
        <ErrorBoundary>
          <AppProviders>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: 'transparent' },
                headerTintColor: C.text,
                headerTitleStyle: { fontFamily: F.displayBold },
                contentStyle: { backgroundColor: 'transparent' },
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="burn" options={{ title: 'SKR buy & burn' }} />
              <Stack.Screen name="safety" options={{ title: 'Safety' }} />
              <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
              <Stack.Screen name="terms" options={{ title: 'Terms' }} />
              <Stack.Screen name="settings" options={{ title: 'Settings' }} />
              <Stack.Screen name="edit" options={{ title: 'Edit Passport', presentation: 'modal' }} />
              <Stack.Screen name="m/[label]/[slug]" options={{ title: '' }} />
              <Stack.Screen name="meetups/new" options={{ title: 'Host a meetup' }} />
            </Stack>
            <StatusBar style="light" />
          </AppProviders>
        </ErrorBoundary>
      </SafeAreaProvider>
      </Backdrop>
    </GestureHandlerRootView>
  )
}
