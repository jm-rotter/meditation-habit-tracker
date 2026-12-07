import { addDays, dayKey, parseKey } from './store.js'
import { weekKeys } from './habitStats.js'
import { bestDay, habitWeek } from './weeklyStats.js'
import { completionsOf } from './taskDates.js'

// Insights Review numbers for a calendar week or month (pure, no React). range: 'week' | 'month'.
const pad = n => String(n).padStart(2, '0')

/** every dayKey of the month, oldest first */
export const monthKeys = (year, month0) =>
  Array.from({ length: new Date(year, month0 + 1, 0).getDate() }, (_, i) => `${year}-${pad(month0 + 1)}-${pad(i + 1)}`)

/** the period `offset` periods from the one holding today (0 = current, -1 = the one before): { keys, current } */
export function periodKeys(range, offset, { today = dayKey(), weekStart = 1 } = {}) {
  const t = parseKey(today)
  const keys = range === 'week' ? weekKeys(dayKey(addDays(t, offset * 7)), weekStart)
    : (x => monthKeys(x.getFullYear(), x.getMonth()))(new Date(t.getFullYear(), t.getMonth() + offset, 1))
  return { keys, current: offset === 0 }
}

/** the previous period's days to compare with: the same number of days while the period is still running */
export function prevKeys(range, offset, opts = {}) {
  const today = opts.today || dayKey()
  const { keys } = periodKeys(range, offset - 1, opts)
  return offset === 0 ? keys.slice(0, periodKeys(range, 0, opts).keys.filter(k => k <= today).length) : keys
}

/** longest run of 'done' days; 'off' days neither extend nor break it, anything else breaks it */
const longestRun = days => {
  let best = 0, run = 0
  for (const x of days) if (x.state === 'done') best = Math.max(best, ++run); else if (x.state !== 'off') run = 0
  return best
}
const distinct = arr => new Set(arr).size

/**
 * d: { habits, habitDone, minutesByDay, focusByDay, tasks, moods, journal }; all: every key of the period, oldest first.
 * Totals stop at today. Habits are summed week by week (habitWeek on each calendar week's slice),
 * so a weekly-count target applies per week; each habit's `days` covers the whole period (later days 'future').
 */
export function periodSummary(d, all, { today = dayKey(), weekStart = 1 } = {}) {
  const keys = all.filter(k => k <= today)
  const inPeriod = new Set(keys)
  const current = all[0] <= today && today <= all[all.length - 1]
  const mins = d.minutesByDay || {}, foc = d.focusByDay || {}, moods = d.moods || {}

  const med = keys.reduce((s, k) => s + (mins[k] || 0), 0)
  const medDays = keys.filter(k => mins[k] > 0).length
  const focusMin = keys.reduce((s, k) => s + (foc[k] || 0), 0)
  const focusDays = keys.filter(k => foc[k] > 0).length
  const taskKeys = (d.tasks || []).flatMap(completionsOf).map(ts => dayKey(new Date(ts))).filter(k => inPeriod.has(k))
  const journalKeys = (d.journal || []).map(j => j.date).filter(k => inPeriod.has(k))
  let moodSum = 0, moodDays = 0
  for (const k of keys) { const m = moods[k]; if (m >= 1 && m <= 5) { moodSum += m; moodDays++ } }

  const groups = []
  for (const k of all) { const w = weekKeys(k, weekStart)[0]; if (!groups.length || groups[groups.length - 1].w !== w) groups.push({ w, keys: [] }); groups[groups.length - 1].keys.push(k) }
  const habits = d.habits || []
  const acc = habits.map(h => ({ id: h.id, name: h.name, icon: h.icon, color: h.color, done: 0, due: 0, days: [] }))
  for (const g of groups) habitWeek(habits, d.habitDone, g.keys, { today, weekStart }).perHabit.forEach((p, i) => { acc[i].done += p.done; acc[i].due += p.due; acc[i].days.push(...p.days) })
  const perHabit = acc.map(p => ({ ...p, bestRun: longestRun(p.days) }))
  const dueAll = perHabit.reduce((s, p) => s + p.due, 0), doneAll = perHabit.reduce((s, p) => s + p.done, 0)

  const empty = !med && !focusMin && !taskKeys.length && !journalKeys.length && !moodDays && !doneAll
  return {
    keys, elapsed: keys.length, current, empty, med, medDays, focusMin, focusDays,
    tasks: taskKeys.length, taskDays: distinct(taskKeys), journal: journalKeys.length, journalDays: distinct(journalKeys),
    moodAvg: moodDays ? moodSum / moodDays : null, moodDays,
    habitRate: dueAll ? doneAll / dueAll : null, perHabit, bestDay: bestDay(keys, mins, foc),
  }
}

/** the earliest day with any data (sessions, moods, habits' ticks or created dates, focus, journal, task completions), else today */
export function earliestKey(d, today = dayKey()) {
  let min = today
  const see = k => { if (typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && k < min) min = k }
  for (const s of d.sessions || []) see(s.date)
  for (const f of d.focus || []) see(f.date)
  for (const j of d.journal || []) see(j.date)
  Object.keys(d.moods || {}).forEach(see)
  for (const h of d.habits || []) { see(h.created); Object.keys(h.done || {}).forEach(see) }
  for (const t of d.tasks || []) for (const ts of completionsOf(t)) see(dayKey(new Date(ts)))
  return min
}

/** the offset (<= 0) of the period holding `key` */
export function firstOffset(range, key, { today = dayKey(), weekStart = 1 } = {}) {
  if (range === 'month') return (+key.slice(0, 4) - +today.slice(0, 4)) * 12 + (+key.slice(5, 7) - +today.slice(5, 7))
  const start = k => parseKey(weekKeys(k, weekStart)[0])
  return Math.round((start(key) - start(today)) / (7 * 864e5))
}

/** which period opens first: the last full one while the current one is under 3 days old (and there is one to show) */
export function defaultOffset(range, { today = dayKey(), weekStart = 1, first = 0 } = {}) {
  const elapsed = periodKeys(range, 0, { today, weekStart }).keys.filter(k => k <= today).length
  return elapsed < 3 && first < 0 ? -1 : 0
}

const METRICS = ['med', 'focusMin', 'tasks', 'journal', 'moodAvg', 'habitRate']
/** cur - prev for each metric; null when prev has no data (or that metric is missing on either side) */
export function comparePeriods(cur, prev) {
  return Object.fromEntries(METRICS.map(m => [m, !prev || prev.empty || cur[m] == null || prev[m] == null ? null : cur[m] - prev[m]]))
}

// tile id -> days it was used in the period; mood and journal only for a month
const USE = { focus: s => s.focusDays, tasks: s => s.taskDays, med: s => s.medDays, mood: s => s.moodDays, journal: s => s.journalDays }
/** up to 4 stat tiles: habits kept first, then whatever was used on the most days (ties keep this order) */
export function pickTiles(s, range) {
  const ids = Object.keys(USE).filter(id => (range === 'month' || (id !== 'mood' && id !== 'journal')) && USE[id](s) > 0)
  ids.sort((a, b) => USE[b](s) - USE[a](s))
  return [...(s.habitRate != null ? ['habits'] : []), ...ids].slice(0, 4)
}

/** the one thing that stood out: a run of 5+ days of one habit, else the best day, else nothing */
export function highlight(s) {
  const top = s.perHabit.reduce((b, p) => (p.bestRun > (b?.bestRun || 0) ? p : b), null)
  if (top?.bestRun >= 5) return { kind: 'run', habit: top }
  return s.bestDay ? { kind: 'day', key: s.bestDay } : null
}
