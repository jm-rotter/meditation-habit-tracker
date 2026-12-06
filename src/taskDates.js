// Pure date + task helpers (no React), shared by data.jsx, the task UI and the parser tests.
// Dates are local 'YYYY-MM-DD' keys, times 'HH:MM'.

const pad = n => String(n).padStart(2, '0')
export const keyOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const plusDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d) }
/** current hour, and a timestamp n days ago (helpers so render code stays readable) */
export const hourNow = () => new Date().getHours()
export const daysAgoTs = n => Date.now() - n * 864e5
export const weekdayOf = k => dateOf(k).getDay()

function plusMonths(k, n) {
  const d = dateOf(k), day = d.getDate()
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
  t.setDate(Math.min(day, last))
  return keyOf(t)
}

/** how many units a repeat steps by ({ every, n }); old repeats have no `n` and step by 1 */
const stepsOf = repeat => Math.max(1, (repeat.n | 0) || 1)
/** Monday of the week `k` falls in (weeks start on Monday) */
const mondayOf = k => plusDays(k, -((weekdayOf(k) + 6) % 7))

/** the next date after `k` that matches the repeat rule */
function step(repeat, k) {
  const n = stepsOf(repeat)
  switch (repeat.every) {
    case 'day': return plusDays(k, n)
    case 'weekday': { let x = plusDays(k, 1); while ([0, 6].includes(weekdayOf(x))) x = plusDays(x, 1); return x }
    case 'week': {
      const days = repeat.days?.length ? repeat.days : null
      if (!days) return plusDays(k, 7 * n)
      // a later matching day in the same (Monday-start) week, else the first one n weeks on
      const sunday = plusDays(mondayOf(k), 6)
      for (let x = plusDays(k, 1); x <= sunday; x = plusDays(x, 1)) if (days.includes(weekdayOf(x))) return x
      let x = plusDays(mondayOf(k), 7 * n)
      for (let i = 0; i < 6 && !days.includes(weekdayOf(x)); i++) x = plusDays(x, 1)
      return x
    }
    case 'month': return plusMonths(k, n)
    case 'year': return plusMonths(k, 12 * n) // clamps 29 Feb to 28 Feb
    default: return plusDays(k, 1)
  }
}
const matches = (repeat, k) => repeat.every === 'weekday' ? ![0, 6].includes(weekdayOf(k))
  : repeat.every === 'week' && repeat.days?.length ? repeat.days.includes(weekdayOf(k)) : true
/** first occurrence on or after `from` (used when a repeat is set on an undated task) */
export function firstOccurrence(repeat, from = keyOf()) {
  return matches(repeat, from) ? from : step({ ...repeat, n: 1 }, from) // the next matching day, whatever the interval
}

/**
 * next due date when a repeating task is completed: one step after its due date, and never in the
 * past or today (finishing an overdue daily task schedules it for tomorrow, not for yesterday)
 */
export function nextDue(repeat, due, today = keyOf()) {
  let n = step(repeat, due || today)
  for (let i = 0; n <= today && i < 1000; i++) n = step(repeat, n)
  return n
}

/** all completion timestamps of a task (recurring tasks keep a history in `completions`) */
export const completionsOf = t => {
  const c = t.completions || []
  return t.done && t.doneAt ? [...c, t.doneAt] : c
}
/** how many task completions fall in [from, to) (timestamps) */
export const completedBetween = (tasks, from, to = Infinity) => {
  let n = 0
  for (const t of tasks) for (const ts of completionsOf(t)) if (ts >= from && ts < to) n++
  return n
}

/**
 * Where an open task lives: 'today' (planned for today or earlier, or due today/overdue),
 * 'upcoming' (dated or planned in the future) or 'anytime' (no date, not planned).
 */
export function bucketOf(t, today = keyOf()) {
  if ((t.today && t.today <= today) || (t.due && t.due <= today)) return 'today'
  if (t.due || t.today) return 'upcoming'
  return 'anytime'
}
/** the day an upcoming task shows under: its plan day or due date, whichever comes first */
export const dayFor = t => (t.today && (!t.due || t.today < t.due) ? t.today : t.due)

/** what "move to tomorrow" / snooze changes: overdue/due-today dates move, plans move */
export function snoozePatch(t, today = keyOf()) {
  const tmr = plusDays(today, 1), p = {}
  if (t.due && t.due <= today) p.due = tmr
  if (!p.due || t.today) p.today = tmr
  if (p.due && t.today) p.today = null // the new due date already puts it on tomorrow
  return p
}

/** the patch that rolls a repeating task forward after it was completed (same id, new due) */
export function rollForward(t, now = Date.now()) {
  const due = nextDue(t.repeat, t.due, keyOf(new Date(now)))
  return {
    ...t, due, done: false, doneAt: now, today: null,
    completions: [...(t.completions || []), now].slice(-500),
    subtasks: t.subtasks?.map(s => ({ ...s, done: false })),
  }
}

const WD = d => d.toLocaleDateString(undefined, { weekday: 'short' })
const MON = d => d.toLocaleDateString(undefined, { month: 'short' })
/** 'Today', 'Tomorrow', 'Yesterday', 'Fri' (this week) or 'Mon 9 Dec' (plus year if not this year) */
export function fmtDay(k, today = keyOf(), { long = false } = {}) {
  if (!k) return ''
  if (k === today) return 'Today'
  if (k === plusDays(today, 1)) return 'Tomorrow'
  if (k === plusDays(today, -1)) return 'Yesterday'
  const d = dateOf(k)
  if (!long && k > today && k < plusDays(today, 7)) return d.toLocaleDateString(undefined, { weekday: long ? 'long' : 'short' })
  const s = `${WD(d)} ${d.getDate()} ${MON(d)}`
  return d.getFullYear() === dateOf(today).getFullYear() ? s : `${s} ${d.getFullYear()}`
}
/** '17:30' -> '5:30 pm' (or the locale's style) */
export function fmtTime(hm) {
  if (!hm) return ''
  const [h, m] = hm.split(':').map(Number)
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
export const REPEAT_LABEL = { day: 'Daily', weekday: 'Weekdays', week: 'Weekly', month: 'Monthly', year: 'Yearly' }
const SHORT_WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const UNIT = { day: 'days', week: 'weeks', month: 'months', year: 'years' }
/** 'Daily', 'Every Mon, Wed', 'Every 3 days', 'Every 2 weeks on Mon, Thu', 'Every 2 months', 'Yearly' */
export function repeatLabel(r) {
  if (!r) return ''
  const n = stepsOf(r)
  const days = r.every === 'week' && r.days?.length ? [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => SHORT_WD[d]).join(', ') : null
  if (n > 1 && UNIT[r.every]) return `Every ${n} ${UNIT[r.every]}${days ? ' on ' + days : ''}`
  if (days) return r.days.length === 7 ? 'Daily' : 'Every ' + days
  return REPEAT_LABEL[r.every] || 'Repeats'
}

const Q_RANK = t => (t.urgent && t.important ? 0 : t.important ? 1 : t.urgent ? 2 : 3)
/**
 * tasks worth planning for today, best first: overdue, due today, Do first, Schedule, due this week,
 * then the rest (newest first). Skips done tasks and ones already planned for today.
 */
export function planSuggestions(tasks, today = keyOf()) {
  const week = plusDays(today, 7)
  const rank = t => (t.due && t.due < today ? 0 : t.due === today ? 1 : t.urgent && t.important ? 2 : t.important ? 3 : t.due && t.due <= week ? 4 : 5)
  return tasks.filter(t => !t.done && !(t.today && t.today <= today) && !(t.due && t.due > week && !t.important))
    .map(t => [rank(t), t]).sort((a, b) => a[0] - b[0] || (a[1].due || '9').localeCompare(b[1].due || '9') || (a[0] === 5 ? (b[1].created || 0) - (a[1].created || 0) : (a[1].created || 0) - (b[1].created || 0)))
    .map(x => x[1])
}
/** order for a Today list: overdue first, then timed tasks by time, then by priority */
export const todayOrder = today => (a, b) =>
  (!!(b.due && b.due < today) - !!(a.due && a.due < today)) || (a.time || '99').localeCompare(b.time || '99') || Q_RANK(a) - Q_RANK(b) || (a.created || 0) - (b.created || 0)
export const priorityOrder = (a, b) => Q_RANK(a) - Q_RANK(b) || (a.due || '9').localeCompare(b.due || '9') || (b.created || 0) - (a.created || 0)
