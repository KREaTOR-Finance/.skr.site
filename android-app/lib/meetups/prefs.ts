// The devnet setting. Meetups only exist in the devnet test build; this switch shows or hides them.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { MEETUPS_BUILD } from '@/lib/theme'

const KEY = 'skr.meetups.devnet.on'
let on = MEETUPS_BUILD
let loaded = false
const listeners = new Set<() => void>()

export async function loadMeetupPref() {
  try {
    const v = await AsyncStorage.getItem(KEY)
    on = MEETUPS_BUILD && v !== '0'
  } catch {}
  loaded = true
  listeners.forEach((l) => l())
}
export const meetupsOn = () => on
export const meetupPrefLoaded = () => loaded
export async function setMeetupsOn(v: boolean) {
  on = MEETUPS_BUILD && v
  listeners.forEach((l) => l())
  try {
    await AsyncStorage.setItem(KEY, v ? '1' : '0')
  } catch {}
}
export function onMeetupPref(l: () => void) {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
