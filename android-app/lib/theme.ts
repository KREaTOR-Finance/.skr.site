export const C = {
  bg: '#0a0a0a',
  panel: '#121414',
  panel2: '#171a19',
  line: '#26302d',
  text: '#e8e8e8',
  muted: '#9a9a9a',
  dim: '#6f7471',
  teal: '#00c9a7',
  tealDim: 'rgba(0,201,167,0.14)',
  chrome: '#cfd3d6',
  chromeDark: '#7d817f',
  ok: '#3ddc97',
  bad: '#ff6b6b',
  warn: '#ffb547',
}

export const F = {
  display: 'Syne_800ExtraBold',
  displayBold: 'Syne_700Bold',
  sans: 'Outfit_400Regular',
  sansMed: 'Outfit_500Medium',
  sansBold: 'Outfit_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
}

// The devnet test build points at the meetups preview (EXPO_PUBLIC_SITE); store builds use skr.site.
export const SITE = (process.env.EXPO_PUBLIC_SITE || 'https://www.skr.site').replace(/\/+$/, '')
// Host a meetup Round 1 runs on Solana devnet and only in builds made with EXPO_PUBLIC_MEETUPS=devnet.
export const MEETUPS_BUILD = process.env.EXPO_PUBLIC_MEETUPS === 'devnet'
