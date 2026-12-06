// What sleep does to the day: next-day effects, 7-day sleep debt and night wake-ups. Pure; `today` is passed in.
import { addDays, dayKey, parseKey } from './store.js'
import { fmtSleep } from './sleepLog.js'

const H = 3600000, M = 60000
const MIN_NIGHTS = 10, MIN_SIDE = 3, WAKE_MIN = 2 * M
const mean = a => a.reduce((s, x) => s + x, 0) / a.length
const back = (today, n) => dayKey(addDays(parseKey(today), -n))
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const fmtN = x => String(Math.round(x * 10) / 10)

/** nights (ms > 0) logged in the 60 days up to `today` */
export const nightsLogged = (sleep, today) => {
  const from = back(today, 59)
  return Object.entries(sleep || {}).filter(([k, e]) => k >= from && k <= today && e?.ms > 0).length
}

// metric -> how to read the day, the smallest difference worth saying, and how to say it (sign: long nights are better when +1 higher / -1 lower)
const METRICS = [
  { metric: 'mood', min: 0.5, sign: 1, val: (k, d) => num(d.moods?.[k]), say: (x, h) => `Your mood is about ${fmtN(x)} ${x === 1 ? 'point' : 'points'} higher after ${h}h+ nights.`, today: true },
  { metric: 'focus', min: 15, sign: 1, val: (k, d) => num(d.focus?.[k]) ?? 0, say: (x, h) => `You focus about ${Math.round(x)} min more after ${h}h+ nights.` },
  { metric: 'phone', min: 20, sign: -1, val: (k, d) => { const ms = num(d.phoneDays?.[k]?.totalMs); return ms > 0 ? ms / M : null }, say: (x, h) => `You use your phone about ${Math.round(x)} min less after ${h}h+ nights.` },
]

/**
 * Days after longer (>= splitH) vs shorter nights, for mood, focus minutes and phone minutes. Only differences in the
 * helpful direction that are big enough, with at least 3 days per side and 10 logged nights; strongest two first.
 */
export function nextDayEffects({ sleep, moods, focus, phoneDays }, today, { splitH = 7 } = {}) {
  if (nightsLogged(sleep, today) < MIN_NIGHTS) return []
  const from = back(today, 59), rows = Object.entries(sleep).filter(([k, e]) => k >= from && k <= today && e?.ms > 0)
  const data = { moods, focus, phoneDays }, out = []
  for (const m of METRICS) {
    const long = [], short = []
    for (const [k, e] of rows) {
      if (k === today && !m.today) continue // a day in progress hasn't happened yet
      const v = m.val(k, data)
      if (v != null) (e.ms >= splitH * H ? long : short).push(v)
    }
    if (long.length < MIN_SIDE || short.length < MIN_SIDE) continue
    const better = mean(long), worse = mean(short), gain = (better - worse) * m.sign
    if (gain >= m.min) out.push({ metric: m.metric, better, worse, text: m.say(gain, splitH), score: gain / m.min })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 2).map(({ score, ...f }) => f)
}

/** Net shortfall against `goalH` over the last 7 days (extra sleep offsets short nights, never below zero). null under 3 logged nights. */
export function sleepDebt(sleep, today, goalH = 8) {
  const from = back(today, 6)
  const rows = Object.entries(sleep || {}).filter(([k, e]) => k >= from && k <= today && e?.ms > 0)
  if (rows.length < 3) return null
  const ms = Math.max(0, rows.reduce((s, [, e]) => s + goalH * H - e.ms, 0))
  return { ms, nights: rows.length, text: ms > 0 ? `${fmtSleep(ms)} short this week` : 'On target this week' }
}

/**
 * Times the phone came on for 2+ minutes between two screen-off gaps inside [bed, wake]. `intervals` are [start, end]
 * screen-off gaps (any order). null when none of them touch the night, so absent data shows nothing.
 */
export function wakeUps(night, intervals) {
  const { bed, wake } = night || {}
  if (!(bed > 0) || !(wake > bed)) return null
  const gaps = (intervals || []).filter(g => Array.isArray(g) && g.length >= 2 && typeof g[0] === 'number' && g[1] > g[0] && g[0] < wake && g[1] > bed).sort((a, b) => a[0] - b[0])
  if (!gaps.length) return null
  let n = 0, end = gaps[0][1]
  for (const [s, e] of gaps.slice(1)) {
    if (s > end && s - end >= WAKE_MIN && end >= bed && s <= wake) n++
    end = Math.max(end, e)
  }
  return n
}

/** Last night's wake-ups and the average over the last 7 nights that have screen data: { last, avg, nights } or null. */
export function wakeSummary(sleep, phoneDays, today) {
  const counts = []
  for (let i = 0; i < 7; i++) {
    const k = back(today, i), e = sleep?.[k]
    if (!(e?.ms > 0)) continue
    const n = wakeUps(e, [...(phoneDays?.[back(today, i + 1)]?.screenOff || []), ...(phoneDays?.[k]?.screenOff || [])])
    if (n != null) counts.push({ i, n })
  }
  if (!counts.length) return null
  return { last: counts[0].i === 0 ? counts[0].n : null, avg: Math.round(mean(counts.map(c => c.n)) * 10) / 10, nights: counts.length }
}
