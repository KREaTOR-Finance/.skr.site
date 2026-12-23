import { Doc } from '@/ui/doc'

export default function Terms() {
  return (
    <Doc
      title="Terms"
      link="https://www.skr.site/terms"
      intro="SKR.site is a free, independent tool. It explains public Solana transactions in plain words, counts Solana Mobile's SKR buy and burn, and makes a Passport card from on-chain facts."
      sections={[
        {
          h: 'Use',
          items: [
            'Browsing is read-only. Editing your own Passport asks your wallet to sign only the Passport record updates you approve; SKR.site never signs for you, never holds custody and never moves funds or tokens.',
            'Record deposits and network fees are paid by your wallet to Solana when you approve an edit. They are shown before you sign.',
            'Data can be late or wrong. Each number says whether it is exact or estimated; check important facts on Solscan.',
          ],
        },
        {
          h: 'No warranty',
          items: ['The app is provided as is, without warranty. It is not financial advice. It is not affiliated with Solana Foundation, Solana Mobile or AllDomains.'],
        },
      ]}
    />
  )
}
