// All data comes from skr.site's server API routes (mainnet, read through Helius on the server).
// The app holds no RPC keys. Errors are turned into plain words, never raw text.
import { SITE } from './theme'

export class ApiError extends Error {
  constructor(message: string, public status = 0) {
    super(message)
  }
}

export function friendly(e: unknown): string {
  const m = String((e as { message?: string })?.message ?? e ?? '')
  if (/too many requests|429|busy/i.test(m)) return 'Solana is busy right now. Wait a few seconds and try again.'
  if (/network request failed|couldn't reach/i.test(m)) return "Couldn't reach skr.site. Check your connection and try again."
  if (m && m.length <= 160 && !/HTTP|api-key|unexpected|rpc|json|undefined|null|TypeError/i.test(m)) return m
  return "We couldn't read that just now. Please try again in a moment."
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 25_000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(`${SITE}${path}`, { ...init, signal: ctrl.signal, headers: { accept: 'application/json', ...(init?.headers ?? {}) } })
  } catch {
    throw new ApiError("Couldn't reach skr.site. Check your connection and try again.")
  } finally {
    clearTimeout(timer)
  }
  let body: unknown = null
  try {
    body = JSON.parse(await res.text(), (_k, v) => (v && typeof v === 'object' && typeof v.$big === 'string' ? BigInt(v.$big) : v))
  } catch {
    body = null
  }
  if (!res.ok) {
    const msg = (body as { error?: string })?.error
    if (res.status === 429) throw new ApiError('Solana is busy right now. Wait a few seconds and try again.', 429)
    throw new ApiError(msg && msg.length < 200 ? msg : "We couldn't read that just now. Please try again in a moment.", res.status)
  }
  return body as T
}

const q = encodeURIComponent
export const api = {
  ecosystem: () => request<any>('/api/ecosystem'),
  staker: (query: string) => request<any>(`/api/ecosystem/staker?q=${q(query)}`),
  burn: () => request<any>('/api/metrics/burn'),
  wallet: (address: string, before?: string) => request<any>(`/api/scan/wallet?address=${q(address)}${before ? `&before=${q(before)}` : ''}`),
  tx: (sig: string) => request<any>(`/api/scan/tx?sig=${q(sig)}`).then((d) => d.tx),
  resolve: (name: string) => request<any>(`/api/scan/resolve?name=${q(name)}`).then((d) => d.owner as string | null),
  names: (addresses: string[]) => request<any>(`/api/scan/names?addresses=${q(addresses.join(','))}`).then((d) => (d.names ?? {}) as Record<string, string | null>),
  symbols: (mints: string[]) => (mints.length ? request<any>(`/api/scan/symbols?mints=${q(mints.join(','))}`).then((d) => d.symbols ?? {}) : Promise.resolve({})),
  passport: (name: string) => request<PassportView>(`/api/passport/view?name=${q(name)}`),
  reverse: (wallet: string) => request<any>(`/api/reverse?wallet=${q(wallet)}`),
  prepareEdit: (body: { name: string; wallet: string; changes: { record: string; value: string }[] }) =>
    request<PrepareResult>('/api/passport/edit/prepare', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, 45_000),
  editStatus: (sig: string) => request<{ confirmed: boolean; failed: boolean; status: string | null }>(`/api/passport/edit/status?sig=${q(sig)}`),
}

export interface PassportView {
  status: 'published' | 'empty' | 'invalid' | 'error'
  domain: string
  label: string
  owner?: string
  picture?: string
  pictureStatus?: 'ok' | 'missing' | 'unsupported'
  wrapped?: boolean
  message?: string
  records: Record<string, string>
  links: { record: string; label: string; text: string; href?: string }[]
  profile: null | { liquid: number; staked: number; yieldEarned: number; unstaking: number; sgt: 'yes' | 'no' | 'unknown'; unavailable?: boolean }
  lamports: number | null
}

export interface PrepareResult {
  domain: string
  transaction: string
  writes: { record: string; label: string; from?: string; to: string; create: boolean }[]
  rentLamports: number
  feeLamports: number
  totalLamports: number
  walletLamports: number
  computeUnits: number
  lastValidBlockHeight: number
  contextSlot?: number
}
