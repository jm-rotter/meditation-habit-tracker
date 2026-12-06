// Pure helpers for the focus picker (no React, so node tests can import them).
import { bucketOf, keyOf, planSuggestions, todayOrder } from './taskDates.js'

/** the most recent focus entry first (entries are appended, but trust ts when present) */
const latestFirst = focus => [...focus].map((f, i) => [f, i]).sort((a, b) => (b[0].ts || 0) - (a[0].ts || 0) || b[1] - a[1]).map(x => x[0])

/**
 * what to offer when starting a focus round:
 * cont = the open task of the most recent focus entry that had a task (to pick up where you left off);
 * picks = open tasks: today's (in Today order), topped up with plan suggestions, without cont;
 * n caps the rows together (cont + picks <= n).
 */
export function upNext(tasks = [], focus = [], today = keyOf(), n = 4) {
  const byId = new Map(tasks.map(t => [t.id, t]))
  const last = latestFirst(focus).find(f => f.taskId)
  const c = last && byId.get(last.taskId)
  const cont = c && !c.done ? c : null
  const todays = tasks.filter(t => !t.done && bucketOf(t, today) === 'today').sort(todayOrder(today))
  const seen = new Set(cont ? [cont.id] : []), picks = [], max = n - (cont ? 1 : 0)
  for (const t of [...todays, ...planSuggestions(tasks, today)]) {
    if (picks.length >= max) break
    if (seen.has(t.id)) continue
    seen.add(t.id); picks.push(t)
  }
  return { cont, picks }
}

/** a subtask list with one step ticked/unticked */
export const toggleSub = (subtasks = [], id) => subtasks.map(s => (s.id === id ? { ...s, done: !s.done } : s))
