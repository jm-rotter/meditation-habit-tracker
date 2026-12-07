// Evening line on Today (pure, no React): the day's recap that opens "Close the day", and once the day
// is closed, what the close did ('Day closed · 2 moved to tomorrow', with 'Close again' while tasks remain).
// Used by TodayTasks.jsx and tests/dayClose.test.mjs.
import { keyOf } from './taskDates.js'
import { dayRecap } from './dayRecap.js'
import { closedLine } from './shutdown.js'

export const DISMISS_KEY = 'dayCloseDismissed'
export const NUDGE_FROM_HOUR = 18

/**
 * {show, closed, open, label, action}. data = useData() (tasks, habits, settings, ...); shutdownDay =
 * settings.taskShutdown, dismissedDay = localStorage 'dayCloseDismissed' (both may be missing).
 * Before closing, label is the recap line (from 18:00, until dismissed); after, the closed line.
 */
export function dayClose(now, data, shutdownDay, dismissedDay) {
  const today = keyOf(now)
  if (shutdownDay === today) {
    const open = dayRecap(data, today).leftovers.length
    return { show: true, closed: true, open, label: closedLine(data.settings?.taskShutdownSum), action: open ? 'Close again' : '' }
  }
  const hidden = { show: false, closed: false, open: 0, label: '', action: '' }
  if (now.getHours() < NUDGE_FROM_HOUR || dismissedDay === today) return hidden
  const r = dayRecap(data, today)
  const active = r.leftovers.length > 0 || r.done > 0 || r.habitsDone > 0 || r.focusMin > 0
  return active ? { show: true, closed: false, open: r.leftovers.length, label: r.line, action: 'Close the day' } : hidden
}
