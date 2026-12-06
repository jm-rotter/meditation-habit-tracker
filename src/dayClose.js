// Evening nudge on Today (pure, no React): one quiet line that opens Evening shutdown.
// Used by TodayTasks.jsx and tests/dayClose.test.mjs.
import { bucketOf, completionsOf, keyOf } from './taskDates.js'

export const DISMISS_KEY = 'dayCloseDismissed'
export const NUDGE_FROM_HOUR = 18

/** {show, open, label}. shutdownDay = settings.taskShutdown, dismissedDay = localStorage 'dayCloseDismissed' (both may be missing) */
export function dayClose(now, tasks, shutdownDay, dismissedDay) {
  const today = keyOf(now)
  const hidden = { show: false, open: 0, label: '' }
  if (now.getHours() < NUDGE_FROM_HOUR || shutdownDay === today || dismissedDay === today) return hidden
  const list = tasks || []
  const open = list.filter(t => !t.done && bucketOf(t, today) === 'today').length
  if (open > 0) return { show: true, open, label: `${open} still on today. Wrap up the day` }
  const finished = list.some(t => completionsOf(t).some(ts => keyOf(new Date(ts)) === today))
  return finished ? { show: true, open: 0, label: 'All done. Close the day' } : hidden
}
