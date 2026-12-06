import { dayKey } from './store.js'
import { weekKeys } from './habitStats.js'
import { habitWeek } from './weeklyStats.js'
import { completionsOf } from './taskDates.js'

// Month-in-review numbers (pure, no React). Months are { year, month0 } like Date (0 = January).
const pad = n => String(n).padStart(2, '0')

/** every dayKey of the month, oldest first */
export const monthKeys = (year, month0) =>
  Array.from({ length: new Date(year, month0 + 1, 0).getDate() }, (_, i) => `${year}-${pad(month0 + 1)}-${pad(i + 1)}`)

/** longest run of 'done' days; 'off' days neither extend nor break it, anything else breaks it */
const longestRun = days => {
  let best = 0, run = 0
  for (const x of days) if (x.state === 'done') best = Math.max(best, ++run); else if (x.state !== 'off') run = 0
  return best
}

/**
 * d: { habits, habitDone, minutesByDay, focusByDay, tasks, moods, journal, badges }.
 * Habits are summed week by week (habitWeek on each calendar week's slice of the month),
 * so a weekly-count target applies per week. Keys stop at today for the current month.
 */
export function monthSummary(d, { year, month0, today = dayKey(), weekStart = 1 }) {
  const all = monthKeys(year, month0)
  const keys = all.filter(k => k <= today)
  const inMonth = new Set(keys)
  const current = all[0] <= today && today <= all[all.length - 1]
  const mins = d.minutesByDay || {}, foc = d.focusByDay || {}, moods = d.moods || {}

  const med = keys.reduce((s, k) => s + (mins[k] || 0), 0)
  const medDays = keys.filter(k => mins[k] > 0).length
  const focusMin = keys.reduce((s, k) => s + (foc[k] || 0), 0)
  const tasks = (d.tasks || []).flatMap(completionsOf).filter(ts => inMonth.has(dayKey(new Date(ts)))).length
  const journal = (d.journal || []).filter(j => inMonth.has(j.date)).length
  const moodCounts = [0, 0, 0, 0, 0]
  let moodSum = 0, moodDays = 0
  for (const k of keys) { const m = moods[k]; if (m >= 1 && m <= 5) { moodCounts[m - 1]++; moodSum += m; moodDays++ } }
  const badgeIds = Object.keys(d.badges || {}).filter(id => inMonth.has(d.badges[id]))

  // habits: one habitWeek per calendar-week slice of the month
  const groups = []
  for (const k of keys) { const w = weekKeys(k, weekStart)[0]; if (!groups.length || groups[groups.length - 1].w !== w) groups.push({ w, keys: [] }); groups[groups.length - 1].keys.push(k) }
  const habits = d.habits || []
  const acc = habits.map(h => ({ id: h.id, name: h.name, icon: h.icon, color: h.color, done: 0, due: 0, days: [] }))
  for (const g of groups) habitWeek(habits, d.habitDone, g.keys, { today, weekStart }).perHabit.forEach((p, i) => { acc[i].done += p.done; acc[i].due += p.due; acc[i].days.push(...p.days) })
  const perHabit = acc.map(({ days, ...p }) => ({ ...p, bestRun: longestRun(days) }))
  const dueAll = perHabit.reduce((s, p) => s + p.due, 0), doneAll = perHabit.reduce((s, p) => s + p.done, 0)

  let bestDay = null, bestVal = 0
  for (const k of keys) { const v = (mins[k] || 0) + (foc[k] || 0); if (v > bestVal) { bestVal = v; bestDay = k } }

  const empty = !med && !focusMin && !tasks && !journal && !moodDays && !doneAll && !badgeIds.length
  return {
    keys, current, empty, med, medDays, focusMin, tasks, journal,
    moodAvg: moodDays ? moodSum / moodDays : null, moodCounts, moodDays,
    habitRate: dueAll ? doneAll / dueAll : null, perHabit, bestDay, badgeIds,
  }
}

/** the earliest month with any data (sessions, moods, habits' ticks or created dates, focus, journal, task completions) */
export function earliestMonth(d, today = dayKey()) {
  let min = today
  const see = k => { if (typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && k < min) min = k }
  for (const s of d.sessions || []) see(s.date)
  for (const f of d.focus || []) see(f.date)
  for (const j of d.journal || []) see(j.date)
  Object.keys(d.moods || {}).forEach(see)
  for (const h of d.habits || []) { see(h.created); Object.keys(h.done || {}).forEach(see) }
  for (const t of d.tasks || []) for (const ts of completionsOf(t)) see(dayKey(new Date(ts)))
  return { year: +min.slice(0, 4), month0: +min.slice(5, 7) - 1 }
}

const METRICS = ['med', 'medDays', 'focusMin', 'tasks', 'journal', 'moodAvg', 'habitRate']
/** cur - prev for each metric; null when prev has no data (or that metric is missing on either side) */
export function compareMonths(cur, prev) {
  return Object.fromEntries(METRICS.map(m => [m, !prev || prev.empty || cur[m] == null || prev[m] == null ? null : cur[m] - prev[m]]))
}
