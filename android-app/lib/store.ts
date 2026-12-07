import AsyncStorage from '@react-native-async-storage/async-storage'

// Only non-secret things are kept on the device: the last name you looked up, the card color,
// whether you've seen the tutorial, and the public address of the wallet you last connected.
const K = { last: 'skr.last', color: 'skr.color', tutorial: 'skr.tutorial.v2', wallet: 'skr.wallet.public' }

async function get(k: string) {
  try {
    return await AsyncStorage.getItem(k)
  } catch {
    return null
  }
}
async function set(k: string, v: string | null) {
  try {
    if (v === null) await AsyncStorage.removeItem(k)
    else await AsyncStorage.setItem(k, v)
  } catch {
    // Storage can fail; nothing depends on it.
  }
}

export const store = {
  lastName: () => get(K.last),
  setLastName: (v: string) => set(K.last, v),
  color: async () => Number((await get(K.color)) ?? 0) || 0,
  setColor: (i: number) => set(K.color, String(i)),
  tutorialSeen: async () => (await get(K.tutorial)) === '1',
  setTutorialSeen: () => set(K.tutorial, '1'),
  wallet: () => get(K.wallet),
  setWallet: (v: string | null) => set(K.wallet, v),
}
