// Sleep from the phone: estimate last night, manual entry, trends. Pure, no React.
// Store `sleep`: { [wakeDayKey]: { bed, wake, ms, source: 'phone'|'phone-approx'|'manual', confirmed } }
import { addDays, dayKey, parseKey } from './store.js'
import * as phone from './phone.js'

const H = 3600000, M = 60000
export const MIN_MS = 3 * H, MAX_MS = 14 * H
const BRIDGE_MS = 3 * M              // a glance at the clock at 3am doesn't end the night
const ok = ms => ms >= MIN_MS && ms <= MAX_MS
const at = (k, h, m = 0) => { const d = parseKey(k); d.setHours(h, m, 0, 0); return d.getTime() }

/** Screen-off intervals as [off, on] (native may send [off,on] or {off,on}); missing -> []. */
const intervals = d => (Array.isArray(d?.screenOff) ? d.screenOff : [])
  .map(x => (Array.isArray(x) ? x : [x?.off, x?.on]))
  .filter(([a, b]) => a > 0 && b > a)

/** Same contract as phone.js longestNightGap (feature q-native-usage-timing): used until that lands. */
function localNightGap(prevDay, day, { bridge = 0 } = {}) {
  const ref = parseKey(day.date), from = addDays(ref, -1).setHours(18, 0, 0, 0), to = new Date(ref).setHours(12, 0, 0, 0)
  const seen = new Set(), gaps = []
  for (const g of [...(prevDay?.screenOff || []), ...(day?.screenOff || [])]) if (!seen.has(g[0])) { seen.add(g[0]); gaps.push([g[0], g[1]]) }
  gaps.sort((x, y) => x[0] - y[0])
  const joined = []
  for (const g of gaps) {
    const last = joined[joined.length - 1]
    if (last && g[0] - last[1] <= bridge) last[1] = Math.max(last[1], g[1])
    else joined.push(g)
  }
  let best = null
  for (const [start, end] of joined) if (start < to && end > from && (!best || end - start > best.ms)) best = { start, end, ms: end - start }
  return best
}
// Looked up by a computed key so the build doesn't fail while phone.js lacks the export.
const NIGHT_GAP = 'longestNightGap'
const nightGap = typeof phone[NIGHT_GAP] === 'function' ? phone[NIGHT_GAP] : localNightGap

/** Estimate the night ending on `day` (phone usage day objects). */
export function estimate(prevDay, day) {
  if (!day?.date) return null
  const a = intervals(prevDay), b = intervals(day)
  if (a.length || b.length) {
    const gap = nightGap(prevDay && { ...prevDay, screenOff: a }, { ...day, screenOff: b }, { bridge: BRIDGE_MS })
    return gap && ok(gap.end - gap.start) ? { bed: gap.start, wake: gap.end, ms: gap.end - gap.start, source: 'phone' } : null
  }
  const bed = prevDay?.lastOff, wake = day.firstOn
  if (!(bed > 0) || !(wake > 0) || wake <= bed) return null
  const ms = wake - bed
  return ok(ms) ? { bed, wake, ms, source: 'phone-approx' } : null
}

/** Manual entry: wake on day k; bed is the latest `bed` clock time before it. */
export function fromClock(k, bedHM, wakeHM) {
  const p = s => (/^\d{1,2}:\d{2}$/.test(s || '') ? s.split(':').map(Number) : null)
  const b = p(bedHM), w = p(wakeHM)
  if (!b || !w) return null
  const wake = at(k, w[0], w[1])
  const bedSameDay = b[0] * 60 + b[1] < w[0] * 60 + w[1]
  const bed = at(bedSameDay ? k : dayKey(addDays(parseKey(k), -1)), b[0], b[1])
  const ms = wake - bed
  return ms > 0 && ms < 20 * H ? { bed, wake, ms } : null
}

const pad = n => String(n).padStart(2, '0')
export const clockOf = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const fmtSleep = ms => {
  const m = Math.round(ms / M), h = Math.floor(m / 60), r = m % 60
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`
}
export const fmtTime = t => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${pad(d.getMinutes())}${h >= 12 ? 'pm' : 'am'}` }
/** Bedtime on one evening-to-morning scale: 11pm = 1380, 1am = 1500. */
export const bedMinutes = t => { const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(); return m < 720 ? m + 1440 : m }

/** Stable getter for other features (e.g. a 'sleep 8 hours' goal): ms slept the night ending on k, or null. */
export const sleepFrom = (sleep, k) => { const ms = sleep?.[k]?.ms; return ms > 0 ? ms : null }
export function sleepFor(k) {
  try { return sleepFrom(JSON.parse(globalThis.localStorage?.getItem('ch.sleep') || '{}'), k) } catch { return null }
}

/** Show the morning check-in? Once per day, mornings to early evening, until answered or skipped. */
export const needsCheckin = (sleep, today, hour, skippedDay) => !sleep?.[today] && skippedDay !== today && hour >= 4 && hour < 18

const mean = a => a.reduce((s, x) => s + x, 0) / a.length
const split = (rows, val, threshold) => {
  const long = [], short = []
  for (const [k, e] of rows) { const v = val(k); if (v != null) (e.ms >= threshold ? long : short).push(v) }
  return long.length >= 2 && short.length >= 2 ? { long: mean(long), short: mean(short), nLong: long.length, nShort: short.length } : null
}

/** 7/30-day averages, bedtime consistency, debt vs target (hours), and next-day mood/focus by sleep length. */
export function trends(sleep, { today, target = 8, moods = {}, focusByDay = {} }) {
  const t = parseKey(today)
  const window = n => { const from = dayKey(addDays(t, -(n - 1))); return Object.entries(sleep || {}).filter(([k, e]) => k >= from && k <= today && e?.ms > 0).sort(([a], [b]) => (a < b ? -1 : 1)) }
  const w7 = window(7), w30 = window(30), threshold = (target - 1) * H
  const beds = w7.filter(([, e]) => e.bed > 0).map(([, e]) => bedMinutes(e.bed))
  const bm = beds.length ? mean(beds) : null
  return {
    n7: w7.length, n30: w30.length,
    avg7: w7.length ? mean(w7.map(([, e]) => e.ms)) : null,
    avg30: w30.length ? mean(w30.map(([, e]) => e.ms)) : null,
    debt: Math.max(0, w7.reduce((s, [, e]) => s + target * H - e.ms, 0)),
    spread: beds.length >= 3 ? Math.round(Math.sqrt(mean(beds.map(x => (x - bm) ** 2)))) : null,
    bedAvg: bm == null ? null : Math.round(bm) % 1440,
    mood: split(w30, k => moods[k] ?? null, threshold),
    focus: split(w30.filter(([k]) => k !== today), k => focusByDay[k] || 0, threshold),
    threshold,
  }
}
