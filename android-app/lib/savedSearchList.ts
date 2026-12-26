// Saved searches on this device: wallet addresses and .skr names the user searched in Passport or SeekerScan.
// Pure list logic lives here so it can be unit tested; storage is AsyncStorage (see savedSearches.ts).
import { detectQuery } from './seekerscan/detect'

export const SAVED_KEY = 'skr.saved.searches'
export const MAX_SAVED = 8

// A wallet address or .skr name in the form we store, or null for anything else (empty, invalid, a signature).
export function savedValue(raw: string): string | null {
  const d: any = detectQuery(raw)
  if (d.kind === 'wallet') return d.address
  if (d.kind === 'skr') return String(d.name).toLowerCase()
  return null
}

const keyOf = (v: string) => (v.endsWith('.skr') ? v.toLowerCase() : v)

export function normalizeList(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (typeof item !== 'string') continue
    const v = savedValue(item)
    if (!v || seen.has(keyOf(v))) continue
    seen.add(keyOf(v))
    out.push(v)
    if (out.length >= MAX_SAVED) break
  }
  return out
}

// Newest first, no duplicates (.skr names compared case-insensitively), capped at MAX_SAVED.
export function addSaved(list: unknown, raw: string): string[] {
  const clean = normalizeList(list)
  const v = savedValue(raw)
  if (!v) return clean
  const k = keyOf(v)
  return [v, ...clean.filter((x) => keyOf(x) !== k)].slice(0, MAX_SAVED)
}

// Parses the JSON stored on the device. Bad data gives an empty list.
export function parseSaved(json: string | null): string[] {
  if (!json) return []
  try {
    return normalizeList(JSON.parse(json))
  } catch {
    return []
  }
}

export function savedLabel(v: string): string {
  return v.endsWith('.skr') || v.length <= 13 ? v : v.slice(0, 4) + '…' + v.slice(-4)
}
