// Pure "move a task to another day" logic (no React): the options in the Move sheet and the patch
// each one applies. See MoveSheet.jsx and ops.move in taskHooks.js.
import { keyOf, plusDays, weekdayOf, dateOf } from './taskDates.js'

/**
 * Tomorrow, This weekend (the coming Saturday; on a Saturday it becomes 'Next weekend', a week later)
 * and Next week (the next Monday, always after tomorrow: on a Sunday that is 8 days away).
 */
export function moveOptions(today = keyOf()) {
  const wd = weekdayOf(today)
  const sat = wd === 6 ? 7 : 6 - wd
  let mon = (8 - wd) % 7 || 7
  if (mon <= 1) mon += 7
  return [
    { id: 'tomorrow', label: 'Tomorrow', day: plusDays(today, 1) },
    { id: 'weekend', label: wd === 6 ? 'Next weekend' : 'This weekend', day: plusDays(today, sat) },
    { id: 'nextweek', label: 'Next week', day: plusDays(today, mon) },
  ]
}

/** Someday drops every date, so it is never offered for repeating tasks (they need a due date) */
export const canSomeday = t => !t?.repeat

/**
 * What moving `t` to `day` changes (`day` null = Someday). A due date on or before `day` moves to it
 * (time and repeat stay) and the plan is dropped; a later deadline stays and the task is planned on
 * `day` instead; undated tasks are just planned. Past days count as today.
 */
export function movePatch(t, day, today = keyOf()) {
  if (day == null) return canSomeday(t) ? { due: null, time: null, today: null } : {}
  if (day < today) day = today
  if (t.due && t.due <= day) return { due: day, today: null }
  return { today: day }
}

/** a native date input's value -> the day to move to, or null while it is partial, invalid or past */
export function applyPick(v, today = keyOf()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return null
  if (keyOf(dateOf(v)) !== v) return null // 2026-13-40 and friends
  return v >= today ? v : null
}
