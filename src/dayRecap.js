// The day in one line (pure, no React): what got done, habits, focus, phone, mood and what is left.
// Used by dayClose.js, Shutdown.jsx and tests/dayRecap.test.mjs.
import { bucketOf, completionsOf, keyOf } from './taskDates.js'
import { isDue, weekStartOf } from './habitStats.js'

const fmtMin = m => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)

/**
 * data: { tasks, habits, habitDone(h, key), focusByDay, phone, moods, settings } (all optional, as from useData()).
 * Returns { done, habitsDone, habitsDue, focusMin, phoneMs (null when unknown), mood, leftovers, line }.
 */
export function dayRecap(data = {}, date = keyOf()) {
  const tasks = data.tasks || [], habits = data.habits || [], doneFn = data.habitDone || (() => false)
  const done = tasks.reduce((n, t) => n + completionsOf(t).filter(ts => keyOf(new Date(ts)) === date).length, 0)
  const weekStart = weekStartOf(data.settings)
  const due = habits.filter(h => isDue(h, date, k => doneFn(h, k), { weekStart }))
  const habitsDue = due.length, habitsDone = due.filter(h => doneFn(h, date)).length
  const focusMin = Math.round(data.focusByDay?.[date] || 0)
  const day = data.phone?.days?.[date]
  const phoneMs = day?.available ? day.totalMs || 0 : null
  const leftovers = tasks.filter(t => !t.done && bucketOf(t, date) === 'today')
  const parts = [done && `${done} done`, habitsDone && `${habitsDone} of ${habitsDue} habit${habitsDue === 1 ? '' : 's'}`, focusMin && `${fmtMin(focusMin)} focus`].filter(Boolean)
  return { done, habitsDone, habitsDue, focusMin, phoneMs, mood: data.moods?.[date] ?? null, leftovers, line: parts.join(' · ') || 'A quiet day. Rest well.' }
}
