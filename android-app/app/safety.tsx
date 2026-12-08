import { Doc } from '@/ui/doc'

export default function Safety() {
  return (
    <Doc
      title="Safety"
      link="https://www.skr.site/safety"
      intro="Browsing is read-only. Editing your own Passport asks your wallet to sign only the record updates you approve. It never moves funds or tokens, and there is no custody."
      sections={[
        {
          h: 'What the app never does',
          items: [
            'It never asks for a seed phrase or private key. Anyone who asks for those, even in our name, is not us.',
            'It never holds keys or custody, and never signs on a server.',
            'It never builds a transaction that sends SOL or tokens to anyone.',
          ],
        },
        {
          h: 'Browsing',
          items: ['Ecosystem, SeekerScan and Passport lookups never connect a wallet or ask for a signature.', 'All data is read from Solana mainnet through skr.site. The app holds no API keys.'],
        },
        {
          h: 'Editing your own Passport',
          items: [
            'Only the wallet that owns a .skr name on chain can edit it. The app checks this before and while signing.',
            'You connect with Mobile Wallet Adapter (Seed Vault on Seeker). Connecting shares only your public address.',
            'Before your wallet asks you to sign, you see which records change, the SOL record deposit and the network fee.',
            'Every transaction is dry-run on Solana mainnet first, and the app refuses anything except AllDomains record create/update instructions for your own name plus a compute budget.',
            'A new record holds a small SOL rent deposit in the record account itself. It is not paid to SKR.site or anyone else.',
          ],
        },
        {
          h: 'Not advice',
          items: ['We don\'t say any token, app or wallet is safe. Guardian review is not a guarantee. Links such as View on Solscan or AllDomains open other sites with their own rules.'],
        },
      ]}
    />
  )
}
