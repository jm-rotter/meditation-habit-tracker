// Pre-fill for the morning sleep check-in, so confirming is one tap. Pure, no React.
// Order: the phone's own estimate, then phone wake/bed filled in with your usual times, then your usual night.
import { addDays, dayKey, parseKey } from './store.js'
import { MAX_MS, MIN_MS, bedMinutes, estimate } from './sleepLog.js'

const NIGHTS = 14, WAKE_FROM = 3, WAKE_TO = 13
const median = xs => { const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : Math.round((s[i - 1] + s[i]) / 2) }
const minOf = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes() }
const atMin = (k, m) => { const d = parseKey(k); d.setHours(0, m, 0, 0); return d.getTime() }

/** median bed and wake of the last two weeks of nights before `today`, placed on last night; null with fewer than 2 */
export function usualNight(sleep = {}, today) {
  const ks = Object.keys(sleep || {}).filter(k => k < today && sleep[k]?.bed > 0 && sleep[k]?.wake > 0).sort().slice(-NIGHTS)
  if (ks.length < 2) return null
  const prev = dayKey(addDays(parseKey(today), -1))
  return { bed: atMin(prev, median(ks.map(k => bedMinutes(sleep[k].bed)))), wake: atMin(today, median(ks.map(k => minOf(sleep[k].wake)))) }
}

/** best guess of the night ending `today`, or null when there is nothing to go on */
export function guessNight({ prevDay, day, sleep, today }) {
  const est = estimate(prevDay, day)
  if (est) return est
  const h = day?.firstOn > 0 ? new Date(day.firstOn).getHours() : -1
  const wakeP = h >= WAKE_FROM && h < WAKE_TO ? day.firstOn : null
  const bedP = prevDay?.lastOff > 0 ? prevDay.lastOff : null
  const u = usualNight(sleep, today)
  if (!u) return null
  const bed = bedP ?? u.bed, wake = wakeP ?? u.wake, ms = wake - bed
  return ms >= MIN_MS && ms <= MAX_MS ? { bed, wake, ms, source: bedP || wakeP ? 'phone-approx' : 'usual' } : null
}
