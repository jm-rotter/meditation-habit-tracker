import { addDays, dayKey, parseKey } from './store.js'

// Habit schedules: h.schedule = { type: 'daily' } | { type: 'days', days: [0..6] } | { type: 'weekly', count: 1..6 }
// (0 = Sunday, like Date.getDay()). Habits without the field are daily.
// `done` is always a (key) => boolean predicate, e.g. k => habitDone(h, k), so auto-tracking counts.
// opts: { weekStart: 0 | 1 (default Monday), today: 'YYYY-MM-DD' (for tests) }

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const weekStartOf = settings => (settings?.weekStartsMonday === false ? 0 : 1)

export function scheduleOf(h) {
  const s = h?.schedule
  if (s?.type === 'days' && s.days?.length) return { type: 'days', days: [...new Set(s.days)].sort() }
  if (s?.type === 'weekly') return { type: 'weekly', count: Math.min(6, Math.max(1, s.count | 0)) }
  return { type: 'daily' }
}

/** the habit's own calendar (ignores weekly progress): weekly habits may be done any day */
export const isScheduled = (h, key) => { const s = scheduleOf(h); return s.type !== 'days' || s.days.includes(parseKey(key).getDay()) }

/** rest day: h.skip = { 'YYYY-MM-DD': true }. A rested scheduled day neither counts nor breaks a streak. */
export const isPaused = (h, key) => !!h?.pausedUntil && key <= h.pausedUntil && key >= (h.pausedFrom || h.pausedUntil)
export const isSkipped = (h, key) => !!h?.skip?.[key] || isPaused(h, key)
const rested = (h, done, k) => isSkipped(h, k) && !done(k)

/** first day of the week containing key (Date at local midnight) */
const weekStartDate = (key, ws = 1) => { const d = parseKey(key); return addDays(d, -((d.getDay() - ws + 7) % 7)) }
export const weekKeys = (key, ws = 1) => { const s = weekStartDate(key, ws); return Array.from({ length: 7 }, (_, i) => dayKey(addDays(s, i))) }
const weekDone = (done, key, ws) => weekKeys(key, ws).filter(done).length
/** weekly habits: does the week containing key have a rest day (one that wasn't also done)? */
export const weekHasSkip = (h, key, ws = 1, done) => !!h?.skip && weekKeys(key, ws).some(k => h.skip[k] && !(done && done(k)))

/** due on key? weekly habits are due until the week's target is met (and stay due on the days they were done) */
export function isDue(h, key, done, opts = {}) {
  if (isSkipped(h, key) && !(done && done(key))) return false
  const s = scheduleOf(h)
  if (s.type === 'days') return s.days.includes(parseKey(key).getDay())
  if (s.type === 'weekly' && done) return done(key) || weekDone(done, key, opts.weekStart ?? 1) < s.count
  return true
}

/** weekly-count habits: progress in the week containing key */
export const weekProgress = (h, done, opts = {}) => ({ done: weekDone(done, opts.today || dayKey(), opts.weekStart ?? 1), count: scheduleOf(h).count })

/** first key worth looking at: creation day or the earliest tick, whichever is earlier */
const startKey = (h, today) => [h.created || today, ...Object.keys(h.done || {})].sort()[0]
const MAX_DAYS = 3660

/** current streak: scheduled days (or weeks for weekly habits) in a row. Today / this week never break it. */
export function habitStreak(h, done, opts = {}) {
  const today = opts.today || dayKey(), ws = opts.weekStart ?? 1, s = scheduleOf(h)
  let n = 0
  if (s.type === 'weekly') {
    let d = weekStartDate(today, ws)
    if (weekDone(done, today, ws) >= s.count) n++
    for (let i = 0; i < 530; i++) {
      d = addDays(d, -7)
      const k = dayKey(d)
      if (weekDone(done, k, ws) >= s.count) n++
      else if (!weekHasSkip(h, k, ws, done)) break
    }
    return n
  }
  let d = parseKey(today)
  for (let i = 0; i < MAX_DAYS; i++, d = addDays(d, -1)) {
    const k = dayKey(d)
    if (!isScheduled(h, k) || rested(h, done, k)) continue
    if (done(k)) n++
    else if (k !== today) break
  }
  return n
}

export function habitStats(h, done, opts = {}) {
  const today = opts.today || dayKey(), ws = opts.weekStart ?? 1, s = scheduleOf(h)
  const first = startKey(h, today)
  const byWeekday = [0, 0, 0, 0, 0, 0, 0]
  let total = 0, best = 0, run = 0
  // walk every day from the first relevant day to today
  for (let d = parseKey(first), i = 0; i < MAX_DAYS; i++, d = addDays(d, 1)) {
    const k = dayKey(d)
    if (k > today) break
    const ok = done(k)
    if (ok) { total++; byWeekday[d.getDay()]++ }
    if (s.type !== 'weekly' && isScheduled(h, k) && !rested(h, done, k)) {
      if (ok) best = Math.max(best, ++run)
      else if (k !== today) run = 0
    }
  }
  if (s.type === 'weekly') {
    for (let d = weekStartDate(first, ws); dayKey(d) <= today; d = addDays(d, 7)) {
      const k = dayKey(d)
      if (weekDone(done, k, ws) >= s.count) best = Math.max(best, ++run)
      else if (dayKey(addDays(d, 6)) < today && !weekHasSkip(h, k, ws, done)) run = 0
    }
  }
  // 30-day completion rate over due days (today only counts once it's done)
  const days = Array.from({ length: 30 }, (_, i) => dayKey(addDays(parseKey(today), i - 29))).filter(k => k >= first && (k !== today || done(k)))
  let rate = 0
  if (s.type === 'weekly') {
    const expected = s.count * days.filter(k => !rested(h, done, k)).length / 7
    rate = expected ? Math.min(1, days.filter(done).length / expected) : 0
  } else {
    const due = days.filter(k => isScheduled(h, k) && !rested(h, done, k))
    rate = due.length ? due.filter(done).length / due.length : 0
  }
  const max = Math.max(...byWeekday)
  return {
    streak: habitStreak(h, done, opts), best, total, unit: s.type === 'weekly' ? 'week' : 'day',
    rate: Math.round(rate * 100), byWeekday, bestWeekday: max > 0 ? byWeekday.indexOf(max) : null,
  }
}

/** true when at least one habit is due on key and every due habit is done. done: (habit, key) => boolean */
export function allDueDone(habits, done, key, opts = {}) {
  const due = habits.filter(h => isDue(h, key, k => done(h, k), opts))
  return due.length > 0 && due.every(h => done(h, key))
}

/** short human description: "Every day", "Mon · Wed · Fri", "3× a week" */
export function scheduleLabel(h) {
  const s = scheduleOf(h)
  if (s.type === 'weekly') return `${s.count}× a week`
  if (s.type === 'days') return s.days.length === 7 ? 'Every day' : s.days.map(d => WEEKDAYS[d]).join(' · ')
  return 'Every day'
}
