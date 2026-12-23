import { PropsWithChildren } from 'react'

// No wallet context is kept open. Mobile Wallet Adapter sessions are opened only when you choose
// to edit your own Passport (see lib/wallet.ts).
export function AppProviders({ children }: PropsWithChildren) {
  return <>{children}</>
}
