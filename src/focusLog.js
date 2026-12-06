import { addDays, dayKey, parseKey } from './store.js'
import { toMs } from './timelog.js'

// Focus log: pure helpers (no React). Old entries may lack id and ts, so everything tolerates that.

/** the `n` day keys ending on `today`, oldest first (a rolling window, not a calendar week) */
export function lastDays(today, n = 7) {
  const d = parseKey(today)
  return Array.from({ length: n }, (_, i) => dayKey(addDays(d, i - n + 1)))
}

/** When an entry ended; old entries without ts count as noon on their day. */
export const entryTs = f => f.ts ?? toMs(f.date, '12:00')

/** Entry match for update/remove: by id, else by object identity (old backups have no id). */
export const matchEntry = (f, key) => (typeof key === 'object' && key ? f === key : f.id != null && f.id === key)

const inKeys = (focus, keys) => { const set = new Set(keys); return focus.filter(f => f.minutes > 0 && set.has(f.date)) }

/** [{ key, total, items }] for days with focus, newest day first, items newest first. */
export function groupByDay(focus, keys) {
  const by = {}
  for (const f of inKeys(focus, keys)) (by[f.date] ||= []).push(f)
  return Object.keys(by).sort().reverse().map(key => {
    const items = by[key].sort((a, b) => entryTs(b) - entryTs(a))
    return { key, total: items.reduce((n, f) => n + f.minutes, 0), items }
  })
}

const sum = list => list.reduce((n, f) => n + f.minutes, 0)

/** minutes of focus on the given days */
export const minutesIn = (focus, keys) => sum(inKeys(focus, keys))

/** Window total, change vs the window before it and the top 3 tasks by minutes. */
export function weekSummary(focus, tasks, keys, prevKeys) {
  const cur = inKeys(focus, keys)
  const total = sum(cur)
  const titles = new Map(tasks.map(t => [t.id, t.title]))
  const by = new Map()
  for (const f of cur) {
    const id = f.taskId || null
    const title = (id && titles.get(id)) || f.label || 'Focus'
    const k = id || 'label:' + title
    by.set(k, { taskId: id, title, minutes: (by.get(k)?.minutes || 0) + f.minutes })
  }
  const top = [...by.values()].sort((a, b) => b.minutes - a.minutes || a.title.localeCompare(b.title)).slice(0, 3)
  return { total, delta: total - sum(inKeys(focus, prevKeys)), top }
}

/** Entry from the add/edit form, or null when the end time is missing or in the future. */
export function entryFromForm({ minutes, dateKey, endHM, taskId, tasks = [], keepLabel, now = Date.now() }) {
  if (!dateKey || !/^\d{1,2}:\d{2}$/.test(endHM || '')) return null
  const ts = toMs(dateKey, endHM)
  if (!(ts <= now)) return null
  const m = Math.round(Number(minutes))
  const task = taskId ? tasks.find(t => t.id === taskId) : null
  return {
    minutes: Number.isFinite(m) ? Math.min(240, Math.max(1, m)) : 25,
    taskId: taskId || null, label: task?.title || (taskId && keepLabel) || 'Focus',
    completed: true, manual: true, date: dayKey(new Date(ts)), ts,
  }
}
