// Your best focus hours (pure, no React): the 2-hour window with the most completed focus minutes
// over the last weeks, lowered by phone use in those hours.
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR
const dayStart = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
const hm = h => `${String(h).padStart(2, '0')}:00`

/**
 * peakWindow(focus, phoneDays, today, { days = 28 }) -> { from: 'HH:MM', to: 'HH:MM', mins } | null
 * Completed rounds are spread over the hours they ran in (entries log their END in ts). Each hour loses
 * 0.5x its phone minutes (hourly data, summed over the days that have focus). Needs 8+ rounds on 5+ days
 * and a positive score; ties go to the earlier window. `mins` is the focus time inside the window.
 */
export function peakWindow(focus = [], phoneDays = {}, today, { days = 28 } = {}) {
  const end = dayStart(today) + DAY, from = end - days * DAY
  const rounds = focus.filter(f => f.completed && f.minutes > 0 && f.ts > from && f.ts - f.minutes * MIN < end)
  if (rounds.length < 8 || new Set(rounds.map(f => f.date)).size < 5) return null
  const mins = Array(24).fill(0), phone = Array(24).fill(0)
  for (const f of rounds) {
    const s = f.ts - f.minutes * MIN, d0 = new Date(s).setHours(0, 0, 0, 0)
    for (let h = 0; h < 48; h++) {
      const a = d0 + h * HOUR, o = Math.min(f.ts, a + HOUR) - Math.max(s, a)
      if (o > 0) mins[h % 24] += o / MIN
    }
  }
  for (const date of new Set(rounds.map(f => f.date))) (phoneDays[date]?.hourly || []).forEach((ms, h) => { phone[h] += ms / MIN })
  const score = h => mins[h] + mins[h + 1] - 0.5 * (phone[h] + phone[h + 1])
  let best = -1
  for (let h = 0; h < 23; h++) if (best < 0 || score(h) > score(best)) best = h
  if (score(best) <= 0) return null
  if (mins[best] === 0 && best < 22) best++ // a lone busy hour starts its window
  return { from: hm(best), to: hm(best + 2), mins: Math.round(mins[best] + mins[best + 1]) }
}

const h12 = h => (h % 12) || 12, ap = h => (h >= 12 && h < 24 ? 'pm' : 'am')
/** { from, to } -> '9-11am', '11am-1pm' */
export function peakLabel({ from, to }) {
  const a = parseInt(from, 10), b = parseInt(to, 10)
  return ap(a) === ap(b) ? `${h12(a)}-${h12(b)}${ap(b)}` : `${h12(a)}${ap(a)}-${h12(b)}${ap(b)}`
}
