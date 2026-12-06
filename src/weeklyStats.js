import { dayKey } from './store.js'
import { scheduleOf, isScheduled, isSkipped } from './habitStats.js'

// Schedule-aware habit numbers for a 7-day window (pure, no React).
// done: (habit, key) => boolean (pass d.habitDone). keys: the 7 dayKeys, oldest first.
// A day is 'future' after today, 'off' before the habit existed / off its calendar / a rest day,
// otherwise 'done' or 'missed'. Today only counts as due once it's done (like habitStats' rate).
// opts: { weekStart, today } (weekStart is accepted for symmetry with habitStats; the window is given by keys).
// rate = done on due days / due days across all habits, or null when nothing was due.
export function habitWeek(habits, done, keys, { today = dayKey() } = {}) {
  let dueAll = 0, doneAll = 0
  const perHabit = (habits || []).map(h => {
    const s = scheduleOf(h)
    const eligible = k => !(h.created && k < h.created) && isScheduled(h, k) && !isSkipped(h, k)
    const tick = k => !!done(h, k)
    const raw = keys.map(k => (k > today ? 'future' : !eligible(k) ? 'off' : tick(k) ? 'done' : k === today ? 'future' : 'missed'))
    const nDone = raw.filter(x => x === 'done').length
    const elapsed = raw.filter(x => x === 'done' || x === 'missed').length
    const due = s.type === 'weekly' ? Math.min(s.count, elapsed) : elapsed
    const kept = Math.min(nDone, due)
    // a weekly-count habit only "misses" as many days as it fell short of its target (the most recent
    // open days); its other open days were optional, so they draw as 'off' and the dots agree with x/y
    let short = s.type === 'weekly' ? due - kept : Infinity
    const state = raw.slice()
    for (let i = state.length - 1; i >= 0; i--) if (state[i] === 'missed') { if (short > 0) short--; else state[i] = 'off' }
    const days = keys.map((key, i) => ({ key, state: state[i] }))
    dueAll += due; doneAll += kept
    return { id: h.id, name: h.name, icon: h.icon, color: h.color, done: kept, due, days }
  })
  return { rate: dueAll ? doneAll / dueAll : null, perHabit }
}

/** the habit with the best rate (ties: more due days), or null when nothing was kept.
 *  Habits due on 3+ days are preferred, so a 2/2 twice-a-week habit doesn't outrank a 5/6 daily one. */
export function topHabit(perHabit) {
  const kept = perHabit.filter(p => p.due && p.done > 0)
  const solid = kept.filter(p => p.due >= 3)
  let best = null
  for (const p of solid.length ? solid : kept) {
    const r = p.done / p.due, b = best && best.done / best.due
    if (!best || r > b || (r === b && p.due > best.due)) best = p
  }
  return best
}

/** the day with the most meditation + focus minutes (ties: the earlier day), or null when nothing was logged */
export function bestDay(keys, minutesByDay = {}, focusByDay = {}) {
  let best = null, top = 0
  for (const k of keys) { const v = (minutesByDay[k] || 0) + (focusByDay[k] || 0); if (v > top) { top = v; best = k } }
  return best
}
