// Hermes' toLocaleString ignores grouping/fraction options, so format by hand (en-US style).
export function grouped(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return '—'
  const neg = n < 0
  let [w, f = ''] = Math.abs(n).toFixed(Math.max(0, Math.min(20, digits))).split('.')
  f = f.replace(/0+$/, '')
  w = w.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}${w}${f ? `.${f}` : ''}`
}
export function skr(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return grouped(n, digits)
}
export const short = (a: string) => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a)
export function ago(at: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.round(now - at))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86_400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`
  return `${Math.floor(s / 86_400)}d ago`
}
export function clock(at: number): string {
  const d = new Date(at * 1000)
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]
  let h = d.getHours()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${mon} ${d.getDate()}, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`
}
export function sol(lamports: number | null | undefined, digits = 6): string {
  if (lamports === null || lamports === undefined || !Number.isFinite(lamports)) return '—'
  return grouped(lamports / 1e9, digits)
}
export const solscanTx = (sig: string) => `https://solscan.io/tx/${sig}`
export const solscanAcct = (a: string) => `https://solscan.io/account/${a}`
