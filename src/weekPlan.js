// Pure week planning (no React): each day's planned load for the next 7 days, and "Spread my week",
// which moves flexible tasks off overloaded days. See WeekStrip.jsx and Tasks.jsx.
import { dayFor, keyOf, plusDays } from './taskDates.js'
import { taskMinutes } from './agenda.js'

export const DAYS = 7
const dayOf = (t, today) => { const k = dayFor(t); return k && k < today ? today : k } // overdue counts today

/** today + 6 days: [{ day, mins, count }] from the open tasks planned or due on each */
export function weekLoad(tasks = [], today = keyOf(), focusLen = 25) {
  const days = Array.from({ length: DAYS }, (_, i) => ({ day: plusDays(today, i), mins: 0, count: 0 }))
  for (const t of tasks) {
    if (t.done) continue
    const d = days.find(x => x.day === dayOf(t, today))
    if (d) { d.mins += taskMinutes(t, focusLen); d.count++ }
  }
  return days
}

/** a fixed time, a repeat, the urgent flag or a bare due date (a deadline) pins a task to its day */
export const isFlexible = t => !t.done && !t.time && !t.repeat && !t.urgent && !!t.today && dayFor(t) === t.today

/** does a day from weekLoad() still fit `m` more minutes under `capacityMin`? (shared by spreadWeek and autoRoll) */
export const hasRoom = (day, m, capacityMin = 240) => day.mins + m <= capacityMin

/**
 * Moves that bring days over `capacityMin` under it: the latest-created flexible tasks go first, each to
 * the lightest later day of the week (only when that leaves it lighter than the day it left).
 * -> [{ id, from, to }]
 */
export function spreadWeek(tasks = [], today = keyOf(), { capacityMin = 240, focusLen = 25 } = {}) {
  const days = weekLoad(tasks, today, focusLen)
  const moves = []
  for (let i = 0; i < days.length - 1; i++) {
    const src = days[i]
    const cands = tasks.filter(t => isFlexible(t) && dayOf(t, today) === src.day).sort((a, b) => (b.created || 0) - (a.created || 0))
    for (const t of cands) {
      if (src.mins <= capacityMin) break
      const m = taskMinutes(t, focusLen)
      let to = null
      for (let j = i + 1; j < days.length; j++) if (!to || days[j].mins < to.mins) to = days[j]
      if (!to || to.mins + m >= src.mins) continue
      src.mins -= m; src.count--; to.mins += m; to.count++
      moves.push({ id: t.id, from: src.day, to: to.day })
    }
  }
  return moves
}
