import { dayKey } from './store.js'
import { scheduleOf, isScheduled } from './habitStats.js'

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
    const skip = k => !!(h.skip && h.skip[k])
    const eligible = k => !(h.created && k < h.created) && isScheduled(h, k) && !skip(k)
    const tick = k => !!done(h, k)
    const raw = keys.map(k => (k > today ? 'future' : !eligible(k) ? 'off' : tick(k) ? 'done' : k === today ? 'future' : 'missed'))
    const nDone = raw.filter(x => x === 'done').length
    const elapsed = raw.filter(x => x === 'done' || x === 'missed').length
    const due = s.type === 'weekly' ? Math.min(s.count, elapsed) : elapsed
    // a weekly habit that hit its target has nothing left to miss
    const days = keys.map((key, i) => ({ key, state: s.type === 'weekly' && raw[i] === 'missed' && nDone >= s.count ? 'off' : raw[i] }))
    const kept = Math.min(nDone, due)
    dueAll += due; doneAll += kept
    return { id: h.id, name: h.name, icon: h.icon, color: h.color, done: kept, due, days }
  })
  return { rate: dueAll ? doneAll / dueAll : null, perHabit }
}

/** the habit with the best rate (ties: more due days), or null when none had anything due */
export function topHabit(perHabit) {
  let best = null
  for (const p of perHabit) {
    if (!p.due) continue
    const r = p.done / p.due, b = best && best.done / best.due
    if (!best || r > b || (r === b && p.due > best.due)) best = p
  }
  return best
}
