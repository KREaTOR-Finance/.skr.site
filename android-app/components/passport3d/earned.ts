// Trophies and stamps are earned only, from facts SKR.site already reads from Solana for this card.
// Nothing here is typed in, bought or self-reported. No dates are invented: stamps say ON-CHAIN.
export interface CardFacts {
  name: string
  address: string
  sgt: boolean
  liquid: number
  staked: number
  yieldEarned: number
  sol: string
  picture?: string
}

export type TrophyKind = 'cup' | 'swap' | 'coin' | 'gem'
export interface Earned {
  id: 'sgt' | 'name' | 'holder' | 'staker'
  label: string
  desc: string
  kind: TrophyKind
  stamp: [string, string]
  ink: string
  rot: number
}

export function earnedFor(d: CardFacts): Earned[] {
  const out: Earned[] = []
  if (d.sgt) out.push({ id: 'sgt', label: 'Seeker Genesis Token', desc: 'This wallet holds a Seeker Genesis Token, checked on Solana.', kind: 'cup', stamp: ['Seeker', 'Genesis'], ink: '#00c9a7', rot: -0.18 })
  if (d.name) out.push({ id: 'name', label: '.skr name', desc: `This wallet owns ${d.name} (AllDomains, on Solana).`, kind: 'swap', stamp: ['.SKR', 'Name'], ink: '#9b7bff', rot: 0.12 })
  if (d.liquid + d.staked > 0) out.push({ id: 'holder', label: 'SKR holder', desc: 'This wallet holds SKR, in the wallet or staked.', kind: 'coin', stamp: ['SKR', 'Holder'], ink: '#ffb547', rot: -0.05 })
  if (d.staked > 0) out.push({ id: 'staker', label: 'SKR staker', desc: 'This wallet has SKR staked in the SKR staking program.', kind: 'gem', stamp: ['SKR', 'Staker'], ink: '#ff6b6b', rot: 0.2 })
  return out
}
