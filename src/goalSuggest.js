// Goal suggestions from phone usage: the biggest habits worth a goal, as ready-to-add goal text.
// Pure. suggestGoals(phoneDays, apps, goals, today, hidden) -> [{ key, app, headline, goalText }], max 2.
import { categorize, fmtDur } from './phone.js'
import { parseGoal } from './goalParse.js'

const WINDOW = 14, MIN_DAYS = 5, MIN_AVG = 30, MAX = 2
const LATE = [22, 23, 0, 1], LATE_SHARE = 0.4, MORNING_HOUR = 9, MORNING_SHARE = 0.6
const SKIP = new Set(['Utilities', 'Wellbeing'])
const M = 60000

const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const shift = (k, n) => { const [y, m, d] = k.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n)) }

/** the day until which a dismissed suggestion stays hidden (30 days) */
export const dismissUntil = today => shift(today, 30)

const limitText = min => `Under ${min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`} of`

export function suggestGoals(phoneDays, apps, goals, today, hidden = {}) {
  const from = shift(today, -WINDOW)
  const days = Object.entries(phoneDays || {}).filter(([k, d]) => d?.available && k >= from && k < today).map(([, d]) => d)
  if (days.length < MIN_DAYS) return []
  const taken = new Set((goals || []).flatMap(g => g?.rule?.pkgs || []))
  const by = {}
  for (const d of days) for (const [pkg, v] of Object.entries(d.apps || {})) {
    const a = (by[pkg] ??= { ms: 0, used: 0, late: 0, hourly: 0, early: 0 })
    a.ms += v.ms || 0
    if ((v.ms || 0) >= M) a.used++
    if (Array.isArray(v.hourly) && v.hourly.length === 24) {
      a.hourly += v.hourly.reduce((s, x) => s + x, 0)
      a.late += LATE.reduce((s, h) => s + v.hourly[h], 0)
    }
    if (typeof v.firstUse === 'number' && v.firstUse > 0) {
      const h = new Date(v.firstUse).getHours()
      if (h >= 4 && h < MORNING_HOUR) a.early++
    }
  }
  const out = []
  const ranked = Object.entries(by).map(([pkg, a]) => ({ pkg, a, avg: a.ms / days.length / M })).sort((x, y) => y.avg - x.avg)
  for (const { pkg, a, avg } of ranked) {
    if (out.length >= MAX) break
    const meta = apps?.[pkg]
    if (avg < MIN_AVG || !meta?.label || meta.system || SKIP.has(categorize(pkg, meta)) || taken.has(pkg)) continue
    if (hidden?.[pkg] && today < hidden[pkg]) continue
    const label = meta.label, rate = `${label}: ${fmtDur(avg * M)} a day`
    let headline = rate, goalText
    if (a.hourly > 0 && a.late / a.hourly >= LATE_SHARE) { headline += ', mostly after 10pm'; goalText = `No ${label} after 10pm` }
    else if (a.used > 0 && a.early / a.used >= MORNING_SHARE) { headline += ', often before 9am'; goalText = `No ${label} before 9am` }
    else goalText = `${limitText(Math.max(15, Math.floor(avg * 0.7 / 15) * 15))} ${label} a day`
    if (!parseGoal(goalText, apps)?.pkgs?.includes(pkg)) continue
    out.push({ key: pkg, app: label, headline, goalText })
  }
  return out
}
