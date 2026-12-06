// Sleep from the phone: estimate last night, manual entry, trends. Pure, no React.
// Store `sleep`: { [wakeDayKey]: { bed, wake, ms, source: 'auto'|'phone'|'phone-approx'|'usual'|'manual', confirmed } }
import { addDays, dayKey, parseKey } from './store.js'
import { longestNightGap } from './phone.js'

const H = 3600000, M = 60000
export const MIN_MS = 3 * H, MAX_MS = 14 * H
const BRIDGE_MS = 3 * M              // a glance at the clock at 3am doesn't end the night
const ok = ms => ms >= MIN_MS && ms <= MAX_MS
const at = (k, h, m = 0) => { const d = parseKey(k); d.setHours(h, m, 0, 0); return d.getTime() }

/** Screen-off intervals as [off, on] (native may send [off,on] or {off,on}); missing -> []. */
const intervals = d => (Array.isArray(d?.screenOff) ? d.screenOff : [])
  .map(x => (Array.isArray(x) ? x : [x?.off, x?.on]))
  .filter(([a, b]) => a > 0 && b > a)

/** Estimate the night ending on `day` (phone usage day objects). */
export function estimate(prevDay, day) {
  if (!day?.date) return null
  const a = intervals(prevDay), b = intervals(day)
  if (a.length || b.length) {
    const gap = longestNightGap(prevDay && { ...prevDay, screenOff: a }, { ...day, screenOff: b }, { bridge: BRIDGE_MS })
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

/** Show (or auto-save) the morning check-in? Once per day, mornings to early evening, until answered, skipped or auto-saved. */
export const needsCheckin = (sleep, today, hour, skippedDay) => !sleep?.[today] && skippedDay !== today && hour >= 4 && hour < 18
/** Today's auto-saved night, shown as one line until noon; null otherwise. */
export const autoLine = (sleep, today, hour) => (sleep?.[today]?.source === 'auto' && hour < 12 ? sleep[today] : null)

const mean = a => a.reduce((s, x) => s + x, 0) / a.length

/** 7/30-day averages and bedtime spread. */
export function trends(sleep, { today }) {
  const t = parseKey(today)
  const window = n => { const from = dayKey(addDays(t, -(n - 1))); return Object.entries(sleep || {}).filter(([k, e]) => k >= from && k <= today && e?.ms > 0).sort(([a], [b]) => (a < b ? -1 : 1)) }
  const w7 = window(7), w30 = window(30)
  const beds = w7.filter(([, e]) => e.bed > 0).map(([, e]) => bedMinutes(e.bed))
  const bm = beds.length ? mean(beds) : null
  return {
    n7: w7.length, n30: w30.length,
    avg7: w7.length ? mean(w7.map(([, e]) => e.ms)) : null,
    avg30: w30.length ? mean(w30.map(([, e]) => e.ms)) : null,
    spread: beds.length >= 3 ? Math.round(Math.sqrt(mean(beds.map(x => (x - bm) ** 2)))) : null,
    bedAvg: bm == null ? null : Math.round(bm) % 1440,
  }
}
