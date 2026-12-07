// Focus that logs itself (pure, no React): when the phone stayed down through a task's planned slot, that
// time becomes an auto focus entry. Gaps are the phone's screen-off intervals (phone.days[day].screenOff).
import { taskMinutes, timedToday } from './agenda.js'
import { bucketOf, completionsOf, keyOf } from './taskDates.js'
import { toMs } from './timelog.js'

const MIN = 60000
const FROM = '07:00', TO = '21:00'      // daytime only: a gap that started before 07:00 is the night
const GAP_MIN = 25 * MIN, BRIDGE = 2 * MIN, LOG_MIN = 10
const HM = /^\d{1,2}:\d{2}$/

/** [start, end] intervals minus `cut` intervals (both sorted or not), dropping empty pieces */
function minus(list, cut) {
  let out = list
  for (const [cs, ce] of cut) out = out.flatMap(([s, e]) => (ce <= s || cs >= e ? [[s, e]] : [[s, cs], [ce, e]].filter(([a, b]) => b > a)))
  return out
}
const clip = (list, s, e) => list.map(([a, b]) => [Math.max(a, s), Math.min(b, e)]).filter(([a, b]) => b > a)
const total = list => list.reduce((n, [a, b]) => n + b - a, 0)

/**
 * timed tasks with a slot on `day`, by start: [{ task, start, end }]. Open tasks as on Today's clock
 * (timedToday); done ones if they were completed that day, at or after the slot's start, and were planned for it
 * (repeating ones roll their due date forward when done, so any such completion that day counts).
 */
export function plannedBlocks(tasks = [], day, focusLen = 25) {
  const out = []
  for (const t of tasks) {
    if (!HM.test(t?.time || '')) continue
    const start = toMs(day, t.time)
    const done = completionsOf(t).some(ts => ts >= start && keyOf(new Date(ts)) === day) && (t.repeat || bucketOf(t, day) === 'today')
    if (!timedToday(t, day) && !done) continue
    out.push({ task: t, start, end: start + taskMinutes(t, focusLen) * MIN })
  }
  return out.sort((a, b) => a.start - b.start)
}

/**
 * detectFocus({ day, tasks, focus, events, gaps, now, seen, focusLen }) -> new focus entries for `day`.
 * A screen-off gap (glances of 2 min or less bridged) that started 07:00 or later, clipped at 21:00, ended by
 * `now` and is 25+ min long, logs focus for a timed task when, after removing calendar events (timed ones),
 * it still covers at least half the task's slot. Minutes are the part no focus entry already covers, rounded
 * down to 5 (under 10: nothing). Each entry has a stable `gapKey` (task id @ start); keys in `seen` are skipped.
 * Entries: { minutes, taskId, label, completed: true, date, ts (= end), start, end, auto: true, gapKey }.
 */
export function detectFocus({ day, tasks = [], focus = [], events = [], gaps = [], now = Date.now(), seen = {}, focusLen = 25 } = {}) {
  const from = toMs(day, FROM), to = toMs(day, TO)
  const joined = []
  for (const g of (gaps || []).filter(g => Array.isArray(g) && typeof g[0] === 'number' && g[1] > g[0]).sort((a, b) => a[0] - b[0])) {
    const last = joined[joined.length - 1]
    if (last && g[0] - last[1] <= BRIDGE) last[1] = Math.max(last[1], g[1])
    else joined.push([g[0], g[1]])
  }
  const free = clip(joined.filter(([s, e]) => s >= from && e <= now), from, to).filter(([s, e]) => e - s >= GAP_MIN)
  if (!free.length) return []
  const busy = (events || []).filter(e => e?.kind === 'event' && !e.allDay).map(e => [e.start, e.end])
  const covered = (focus || []).filter(f => f?.ts && f.minutes > 0).map(f => [f.ts - f.minutes * MIN, f.ts])
  const out = []
  for (const { task, start, end } of plannedBlocks(tasks, day, focusLen)) {
    const active = minus(clip(free, start, end), busy)
    if (total(active) < (end - start) / 2) continue
    const pieces = minus(active, covered)
    const minutes = Math.floor(total(pieces) / MIN / 5) * 5
    if (minutes < LOG_MIN) continue
    const s = pieces[0][0], e = pieces[pieces.length - 1][1], gapKey = `${task.id}@${s}`
    covered.push(...pieces) // two tasks in one slot: the minutes count once
    if (seen?.[gapKey]) continue
    out.push({ minutes, taskId: task.id, label: task.title || 'Focus', completed: true, date: day, ts: e, start: s, end: e, auto: true, gapKey })
  }
  return out
}

/** toast text for what detectFocus logged */
export function detectMessage(entries) {
  const mins = entries.reduce((n, f) => n + f.minutes, 0)
  const what = entries.length === 1 ? `“${entries[0].label}”` : `${entries.length} tasks`
  return `Phone down during ${what} · logged ${mins} min focus`
}
