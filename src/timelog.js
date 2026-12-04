import { addDays, dayKey, parseKey } from './store.js'

export const TIME_CATS = {
  Sleep: { color: '#6c7bd9', icon: '🌙' }, 'Work / Study': { color: '#ffd166', icon: '💻' },
  Exercise: { color: '#ff9a76', icon: '🏃' }, Meditate: { color: '#5eead4', icon: '🧘' },
  Social: { color: '#ff8fb1', icon: '💬' }, Meals: { color: '#9be15d', icon: '🍽️' },
  Leisure: { color: '#c4a6ff', icon: '🎮' }, Commute: { color: '#6ec6ff', icon: '🚆' },
  Chores: { color: '#c9b79c', icon: '🧺' }, Other: { color: '#8a93bd', icon: '✨' },
}
export const TIME_CAT_NAMES = Object.keys(TIME_CATS)
const DAY = 86400000

export const dayStartMs = key => parseKey(key).getTime()
export const toMs = (key, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = parseKey(key); d.setHours(h, m, 0, 0); return d.getTime() }
export const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
export const clock = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
export const fmtSpan = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m` }

/** Meditation sessions appear automatically as read-only blocks. */
export function autoBlocks(sessions) {
  return sessions.filter(s => s.ts).map(s => ({ id: 'auto-' + s.id, cat: 'Meditate', start: s.ts - s.minutes * 60000, end: s.ts, note: s.title, auto: true }))
}

/** Blocks clipped to one calendar day (running blocks end "now"). */
export function segmentsForDay(blocks, key, now = Date.now()) {
  const ds = dayStartMs(key), de = ds + DAY
  return blocks.map(b => {
    const end = b.end ?? now
    return { ...b, s: Math.max(ds, b.start), e: Math.min(de, end) }
  }).filter(x => x.e > x.s).sort((a, b) => a.s - b.s)
}

export function totalsOf(segs) {
  const t = {}
  for (const s of segs) t[s.cat] = (t[s.cat] || 0) + (s.e - s.s)
  return t
}

export function weekTotals(blocks, now = Date.now()) {
  return Array.from({ length: 7 }, (_, i) => {
    const key = dayKey(addDays(new Date(now), i - 6))
    return { key, totals: totalsOf(segmentsForDay(blocks, key, now)) }
  })
}
