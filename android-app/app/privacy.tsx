import { Doc } from '@/ui/doc'

export default function Privacy() {
  return (
    <Doc
      title="Privacy"
      link="https://www.skr.site/privacy"
      intro="SKR.site has no accounts and no sign-up. Here is everything the app touches."
      sections={[
        {
          h: 'What is sent to skr.site',
          items: [
            'The names, wallet addresses and transaction signatures you look up, so our server can read public Solana data about them (through Helius and the public Solana RPC).',
            'When you choose to edit your own Passport: your wallet\'s public address and the record values you typed, so we can check ownership and prepare the unsigned transaction.',
          ],
        },
        {
          h: 'What stays on your phone',
          items: ['The last name you looked up, your card color, whether you saw the tutorial, and the public address of the wallet you last connected. Clear the app\'s storage in Android settings to remove them.'],
        },
        {
          h: 'Permissions',
          items: ['Internet, plus network state (requested by the official Mobile Wallet Adapter library; Android grants it automatically). No contacts, location, files, camera or microphone. The app contains no keys or secrets. Your wallet is only contacted when you choose to edit your own Passport.'],
        },
      ]}
    />
  )
}
