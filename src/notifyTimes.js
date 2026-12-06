import { bedMinutes } from './sleepLog.js'
import { keyOf } from './taskDates.js'

// Notification times inferred from the sleep log and phone use, so nothing needs setting. Pure.
const NIGHTS = 14, DAY = 1440
const pad = n => String(n).padStart(2, '0')
const hm = m => { const x = ((Math.round(m) % DAY) + DAY) % DAY; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}` }
const mins = ts => { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes() }
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }
const lastKeys = now => Array.from({ length: NIGHTS }, (_, i) => keyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)))

/** median wake 'HH:MM' of the last 14 nights (sleep log, else the phone's first use before 11:00), or null */
export function usualWake({ sleep, phoneDays, now = new Date() } = {}) {
  const w = []
  for (const k of lastKeys(now)) {
    const s = sleep?.[k]?.wake, f = phoneDays?.[k]?.firstOn
    if (s > 0) w.push(mins(s))
    else if (f > 0 && mins(f) < 660) w.push(mins(f))
  }
  const m = median(w)
  return m == null ? null : hm(m)
}

/** median bedtime on the evening scale (11pm = 1380, 1am = 1500) over the last 14 nights, or null */
export function usualBed({ sleep, now = new Date() } = {}) {
  const m = median(lastKeys(now).map(k => sleep?.[k]?.bed).filter(b => b > 0).map(bedMinutes))
  return m == null ? null : hm(m)
}

/** when the morning brief goes out: 10 min after the usual wake, else 07:30 */
export function briefTime(input) {
  const w = usualWake(input)
  if (!w) return '07:30'
  const [h, m] = w.split(':').map(Number)
  return hm(h * 60 + m + 10)
}

/** { from, to } quiet window: 30 min before the usual bed until the usual wake (22:30 to 07:00 by default) */
export function quietWindow(input) {
  const b = usualBed(input), w = usualWake(input)
  const [bh, bm] = b ? b.split(':').map(Number) : [23, 0]
  return { from: hm(bh * 60 + bm - 30), to: w || '07:00' }
}
