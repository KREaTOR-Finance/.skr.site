// Host a meetup (Round 1, Solana devnet): the app reads the same skr.site meetup API as the website,
// so the event page, spots, visas and stamps match on both. Nothing here holds a key.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { request } from '@/lib/api'
import type { EventRecord, RecordKind } from './schema'
import type { EventDraft } from './rules'

export interface MeetupConfig {
  enabled: boolean
  cluster?: 'devnet'
  issuer?: string
  credential?: string
  schemas?: Record<RecordKind, string>
  takedown?: string
  reason?: string
}
export interface EventView extends EventRecord {
  address: string
  solscan: string
}
export interface EventDetails {
  event: EventView
  hidden: boolean
  registered: number
  checkedIn: number
  spotsLeft: number
  host: { label: string; wallet: string; hosted: number; real: number }
  me: null | { entrant: number | null; registration: string | null; checkedIn: boolean; checkin: string | null; isHost: boolean }
  cluster: 'devnet'
}
export interface Prepared {
  transaction: string
  attestation: string
  rentLamports: number
  feeLamports: number
  walletLamports: number
  summary: string[]
  cluster: 'devnet'
  entrant?: number
  url?: string
}
export interface Sent {
  signature: string
  attestation: string
  solscan: string
  doorKey?: string
  onlineCode?: string
}
export interface Mine {
  hosting: EventView[]
  going: (EventView & { entrant: number; checkedIn: boolean })[]
  hostAs: string | null
}
export interface PassportStamp {
  id: string
  source: string
  stamp: [string, string]
  title: string
  year: number
  detail: string
  ink: string
  solscan: string
  host?: string
  pending?: boolean
  network?: 'devnet' | 'mainnet'
  url?: string
  at?: number
}

const q = encodeURIComponent
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } })

export const meetupsApi = {
  config: () => request<MeetupConfig>('/api/meetups/config'),
  event: (label: string, slug: string, wallet?: string | null) => request<EventDetails>(`/api/meetups/event?label=${q(label)}&slug=${q(slug)}${wallet ? `&wallet=${q(wallet)}` : ''}`),
  mine: (wallet: string) => request<Mine>(`/api/meetups/mine?wallet=${q(wallet)}`),
  prepareEvent: (label: string, wallet: string, draft: EventDraft) => request<Prepared>('/api/meetups/prepare', post({ kind: 'event', label, wallet, draft })),
  prepareRegister: (label: string, slug: string, wallet: string) => request<Prepared>('/api/meetups/prepare', post({ kind: 'registration', label, slug, wallet })),
  prepareCheckin: (label: string, slug: string, wallet: string, code: string) => request<Prepared>('/api/meetups/prepare', post({ kind: 'checkin', label, slug, wallet, code })),
  send: (kind: RecordKind, wallet: string, transaction: string) => request<Sent>('/api/meetups/send', post({ kind, wallet, transaction })),
  door: (wallet: string, message: string, signature: string) => request<{ doorKey: string; onlineCode: string; event: string }>('/api/meetups/door', post({ wallet, message, signature })),
  stamps: (wallet: string) => request<{ name: string | null; owner: string | null; stamps: PassportStamp[] }>(`/api/passport/stamps?wallet=${q(wallet)}`),
}

let cfgCache: Promise<MeetupConfig> | null = null
export function meetupConfig(): Promise<MeetupConfig> {
  if (!cfgCache) cfgCache = meetupsApi.config().catch((e) => { cfgCache = null; throw e })
  return cfgCache
}

// The host's door key stays on this phone (it can be re-opened by signing a door message).
const DOOR = 'skr.meetups.door.v1'
export async function savedDoor(event: string): Promise<{ doorKey: string; onlineCode: string } | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(DOOR)) || '{}')[event] ?? null
  } catch {
    return null
  }
}
export async function saveDoor(event: string, v: { doorKey: string; onlineCode: string }) {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(DOOR)) || '{}')
    all[event] = v
    await AsyncStorage.setItem(DOOR, JSON.stringify(all))
  } catch {}
}

/** The link people share and the door QR carries. */
export function eventLink(site: string, label: string, slug: string): string {
  const h = site.replace(/^https?:\/\//, '').split('/')[0]
  if (h === 'skr.site' || h.endsWith('.skr.site')) return `https://${label}.skr.site/${slug}`
  return `${site}/m/${label}/${slug}`
}

export const solAmount = (lamports: number) => (lamports / 1e9).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')

// Listeners so the Passport tab and the Meetups tab refresh the moment a visa or stamp lands.
const stampListeners = new Set<() => void>()
export function onStampsChanged(l: () => void) {
  stampListeners.add(l)
  return () => { stampListeners.delete(l) }
}
export function stampsChanged() {
  stampListeners.forEach((l) => l())
}
