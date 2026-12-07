// Pure "Now & next" logic for Today (no React): today's timed tasks, finished focus rounds and
// meditation sessions on one clock, what's next, and free half-hour slots to schedule into.
// Times are ms timestamps; task times are local 'HH:MM' on the day key `today`.
import { bucketOf, dateOf, keyOf } from './taskDates.js'
import { learnedMap } from './taskEstimate.js'

const MIN = 60000, DAY = 1440 * MIN, SLOT = 30 * MIN
const HM = /^\d{1,2}:\d{2}$/
const pad = n => String(n).padStart(2, '0')
const dayStart = k => dateOf(k).getTime()
const atTime = (k, hm) => { const [h, m] = hm.split(':').map(Number); const d = dateOf(k); d.setHours(h, m, 0, 0); return d.getTime() }
export const hmOf = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }

// learned task lengths (taskEstimate.js), kept here so every planner reading taskMinutes uses them.
// App calls setTaskHistory when focus or tasks change; tests call it directly (no args resets it).
let learnedById = new Map()
export const setTaskHistory = ctx => { learnedById = ctx ? learnedMap(ctx) : new Map() }

/** length of a task in minutes: est focus rounds (at least 15), else its own length `mins` (from a day plan), else learned from focus history, else one round */
export const taskMinutes = (t, focusLen = 25) => {
  const fl = Number(focusLen) || 25
  if (Number(t.est)) return Math.max(15, Number(t.est) * fl)
  if (Number(t.mins) > 0) return Number(t.mins)
  return learnedById.get(t.id) || Math.max(15, fl)
}

/**
 * does this open task get a clock slot today? Due today with a time, or planned for today with a
 * time and not overdue. Overdue tasks with a time only do once planned for today (today === day); their own time belonged to another day.
 */
export const timedToday = (t, today = keyOf()) => !t.done && HM.test(t.time || '') &&
  (t.due === today || (!!t.today && t.today <= today && !(t.due && t.due < today)) || t.today === today)

/** open tasks for today (planned or due/overdue) that have no slot on today's clock yet */
export const unscheduled = (tasks = [], today = keyOf()) =>
  tasks.filter(t => !t.done && bucketOf(t, today) === 'today' && !timedToday(t, today))

/**
 * the patch that gives a task a time today. Only undated tasks get due: today (so reminders fire).
 * Dated tasks keep their due date, overdue or not, repeating or not: an overdue task is planned for
 * today ({ time, today }) so its real schedule and how late it is stay visible.
 */
export const schedulePatch = (t, time, today = keyOf()) =>
  !t.due ? { time, due: today } : t.due === today ? { time } : { time, today }

/** does this agenda item block the clock? Timed tasks and timed calendar events; all-day events don't */
export const isBusy = i => i?.kind === 'task' || (i?.kind === 'event' && !i.allDay)

/**
 * today's agenda, sorted by start (all-day events first): [{ kind: 'task'|'event'|'focus'|'meditate', id, title,
 * start, end, past, task?, overdue?, allDay?, color? }]
 * Focus and meditation entries are logged when they end (ts = end), so they start ts - minutes.
 * `events` are calendar items from toAgendaItems() (calendar.js); they are read-only, never stored.
 * Everything is clipped to today; `past` = already over at `now`.
 */
export function agendaFor({ tasks = [], focus = [], sessions = [], events = [], today = keyOf(), focusLen = 25, now = Date.now() } = {}) {
  const ds = dayStart(today), de = ds + DAY, out = []
  const push = (kind, id, title, start, end, extra) => {
    const s = Math.max(ds, start), e = Math.min(de, end)
    if (e > s) out.push({ kind, id, title, start: s, end: e, past: e <= now, ...extra })
  }
  for (const t of tasks) if (timedToday(t, today)) { const s = atTime(today, t.time); push('task', t.id, t.title, s, s + taskMinutes(t, focusLen) * MIN, { task: t, overdue: !!t.due && t.due < today }) }
  for (const f of focus) if (f?.ts && f.minutes > 0) push('focus', 'f-' + f.id, f.label || 'Focus round', f.ts - f.minutes * MIN, f.ts)
  for (const x of sessions) if (x?.ts && x.minutes > 0) push('meditate', 's-' + x.id, x.title || 'Meditation', x.ts - x.minutes * MIN, x.ts)
  for (const e of events || []) if (e?.kind === 'event') push('event', e.id, e.title, e.start, e.end, { allDay: !!e.allDay, ...(e.color ? { color: e.color } : {}) })
  return out.sort((a, b) => a.start - b.start || !!b.allDay - !!a.allDay || a.end - b.end || String(a.id).localeCompare(String(b.id)))
}

/**
 * the task or calendar event that matters on the clock right now: one in progress ({ state: 'now', mins
 * since it started }) or else the next upcoming one ({ state: 'soon', mins until it starts }); null if none.
 * All-day events never count.
 */
export function nextUp(items = [], now = Date.now()) {
  const tasks = items.filter(isBusy)
  const cur = tasks.find(i => i.start <= now && now < i.end)
  if (cur) return { item: cur, state: 'now', mins: Math.floor((now - cur.start) / MIN) }
  const next = tasks.filter(i => i.start > now).sort((a, b) => a.start - b.start)[0]
  return next ? { item: next, state: 'soon', mins: Math.ceil((next.start - now) / MIN) } : null
}

/** '3 min', '1 h', '2 h 5 min' */
export const fmtMins = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`)

/**
 * up to `count` free start times ('HH:MM') on now's day for a task of `durMin` minutes: on :00/:30,
 * after now and not before `dayStart` (minutes from midnight), not overlapping timed tasks or calendar events, ending by `endHour`:00. Suggestions don't overlap
 * each other either, so they offer real alternatives. [] when nothing fits (e.g. late at night).
 */
export function freeSlots(items = [], now = Date.now(), { durMin = 25, count = 3, endHour = 22, dayStart: from = 0 } = {}) {
  const ds = dayStart(keyOf(new Date(now))), cutoff = ds + endHour * 60 * MIN, dur = Math.max(1, durMin) * MIN
  const busy = items.filter(isBusy).map(i => [i.start, i.end])
  const out = []
  let s = ds + Math.max(Math.floor((now - ds) / SLOT) + 1, Math.ceil(from * MIN / SLOT)) * SLOT // the first :00/:30 strictly after now, from dayStart on
  while (out.length < count && s + dur <= cutoff) {
    const hit = busy.filter(([a, b]) => s < b && a < s + dur)
    if (!hit.length) { out.push(hmOf(s)); s = ds + Math.ceil((s + dur - ds) / SLOT) * SLOT; continue }
    s = ds + Math.ceil((Math.max(...hit.map(h => h[1])) - ds) / SLOT) * SLOT // jump past the busy block
  }
  return out
}

/** which timed task or event (if any) a start time 'HH:MM' on `today` would overlap */
export function clashWith(items = [], today, hm, durMin = 25) {
  if (!HM.test(hm || '')) return null
  const s = atTime(today, hm), e = s + durMin * MIN
  return items.find(i => isBusy(i) && s < i.end && i.start < e) || null
}
