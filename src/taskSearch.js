// Pure task search + Logbook helpers (no React), shared by Tasks.jsx and tests/taskSearch.test.mjs.
import { completionsOf, dateOf, keyOf, plusDays, priorityOrder } from './taskDates.js'

/** lowercase, accents stripped: 'Café' -> 'cafe' */
export const norm = s => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** query -> normalized words ('#work' and 'work' are the same word) */
const words = q => norm(q).split(/\s+/).map(w => w.replace(/^#+/, '')).filter(Boolean)
const hay = t => norm([t.title, t.notes, ...(t.tags || []), ...(t.subtasks || []).map(s => s.title)].join('\n'))

/** does every word of `q` appear in the task's title, notes, tags or subtask titles? (blank q: false) */
export function matchTask(t, q) {
  const w = words(q)
  if (!w.length) return false
  const h = hay(t)
  return w.every(x => h.includes(x))
}

/** matching tasks: open ones by priority, then completed ones newest first ([] for a blank query) */
export function searchTasks(tasks, q) {
  const w = words(q)
  if (!w.length) return []
  const hit = tasks.filter(t => { const h = hay(t); return w.every(x => h.includes(x)) })
  return [
    ...hit.filter(t => !t.done).sort(priorityOrder),
    ...hit.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)),
  ]
}

/**
 * Finished work grouped by day, newest first: [[dayKey, [{ t, ts, past }]]].
 * A completed task appears once at its doneAt (past: false, it's the live task). Repeating tasks keep
 * earlier completions in `completions`; those appear as past: true (read-only history). Timestamps
 * after `today` (clock changes) are shown under today. `limit` caps the number of entries; `before` (a day
 * key) keeps only completions from before that day.
 */
export function logbook(tasks, today = keyOf(), limit = Infinity, before = null) {
  const all = []
  for (const t of tasks) {
    const live = t.done && t.doneAt ? t.doneAt : null
    for (const ts of new Set(completionsOf(t))) if (ts && !(before && keyOf(new Date(ts)) >= before)) all.push({ t, ts, past: ts !== live })
  }
  all.sort((a, b) => b.ts - a.ts)
  const groups = new Map()
  for (const e of all.slice(0, limit)) {
    let k = keyOf(new Date(e.ts))
    if (k > today) k = today
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(e)
  }
  return [...groups]
}
/** total entries logbook() would return without a limit (same `before`) */
export const logbookSize = (tasks, before = null) =>
  tasks.reduce((n, t) => n + new Set(completionsOf(t).filter(ts => ts && !(before && keyOf(new Date(ts)) >= before))).size, 0)

/** 'Today', 'Yesterday', else 'Friday · 4 Dec' (year added when not this year) */
export function logDay(k, today = keyOf()) {
  if (k === today) return 'Today'
  if (k === plusDays(today, -1)) return 'Yesterday'
  const d = dateOf(k), y = d.getFullYear() !== dateOf(today).getFullYear()
  return `${d.toLocaleDateString(undefined, { weekday: 'long' })} · ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(y ? { year: 'numeric' } : {}) })}`
}
