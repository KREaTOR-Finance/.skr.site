import React from 'react'
import { View } from 'react-native'
import { Btn, Display, T } from '@/ui/kit'
import { C } from '@/lib/theme'
import { Backdrop } from '@/ui/backdrop'

// Crash-safe: any render error shows a calm screen with a way back, never a red box.
export class ErrorBoundary extends React.Component<React.PropsWithChildren, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {}
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Backdrop><View style={{ flex: 1, backgroundColor: 'transparent', padding: 24, justifyContent: 'center', gap: 14 }}>
        <Display size={24}>Something went wrong</Display>
        <T muted>This screen hit a problem. Nothing was signed and nothing left your wallet.</T>
        <Btn title="Start over" onPress={() => this.setState({ failed: false })} />
      </View></Backdrop>
    )
  }
}
