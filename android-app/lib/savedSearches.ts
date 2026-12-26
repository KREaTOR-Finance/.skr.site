import AsyncStorage from '@react-native-async-storage/async-storage'
import { SAVED_KEY, addSaved, parseSaved } from './savedSearchList'

export { savedLabel, savedValue } from './savedSearchList'

// One shared list for the Passport and SeekerScan tabs, kept only on this device.
const listeners = new Set<(list: string[]) => void>()
const notify = (list: string[]) => listeners.forEach((fn) => fn(list))

export function onSavedSearches(fn: (list: string[]) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export async function getSavedSearches(): Promise<string[]> {
  try {
    return parseSaved(await AsyncStorage.getItem(SAVED_KEY))
  } catch {
    return []
  }
}

export async function rememberSearch(raw: string): Promise<string[]> {
  const list = await getSavedSearches()
  const next = addSaved(list, raw)
  if (next.join('\n') !== list.join('\n')) {
    try {
      await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next))
    } catch {
      // Storage can fail; the search itself still works.
    }
    notify(next)
  }
  return next
}

export async function clearSavedSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SAVED_KEY)
  } catch {}
  notify([])
}
