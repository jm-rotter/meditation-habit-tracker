// Evening nudge on Today (pure, no React): one quiet line, the day's recap, that opens "Close the day".
// Used by TodayTasks.jsx and tests/dayClose.test.mjs.
import { keyOf } from './taskDates.js'
import { dayRecap } from './dayRecap.js'

export const DISMISS_KEY = 'dayCloseDismissed'
export const NUDGE_FROM_HOUR = 18

/**
 * {show, open, label, action}. data = useData() (tasks, habits, ...); shutdownDay = settings.taskShutdown,
 * dismissedDay = localStorage 'dayCloseDismissed' (both may be missing). label is the recap line.
 */
export function dayClose(now, data, shutdownDay, dismissedDay) {
  const today = keyOf(now)
  const hidden = { show: false, open: 0, label: '', action: '' }
  if (now.getHours() < NUDGE_FROM_HOUR || shutdownDay === today || dismissedDay === today) return hidden
  const r = dayRecap(data, today)
  const active = r.leftovers.length > 0 || r.done > 0 || r.habitsDone > 0 || r.focusMin > 0
  return active ? { show: true, open: r.leftovers.length, label: r.line, action: 'Close the day' } : hidden
}
