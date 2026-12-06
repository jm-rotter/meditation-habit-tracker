// Close the day (pure, no React): what happens to each leftover task, tomorrow's top 3 and the day's
// running summary. Used by Shutdown.jsx and tests/shutdown.test.mjs.
import { bucketOf, nextDue, planSuggestions, plusDays, snoozePatch } from './taskDates.js'

/**
 * Everything "Close the day" does to today's leftovers. overrides = { [taskId]: 'someday' | 'drop' }.
 *  default:  moves to tomorrow (snoozePatch); a repeating task that is due skips to its next occurrence
 *  someday:  no plan, no due date, no time (repeating tasks need a due date, so they take the default)
 *  drop:     deleted (repeating tasks take the default: dropping one occurrence must never delete the series)
 * Returns { patches: [{ id, patch }], drops: [id], counts: { moved, someday, deleted } } (moved = to tomorrow or the next occurrence).
 */
/** where a leftover goes by default: 'next' = a due repeating task skips to its next occurrence, else 'tomorrow' */
export const leftoverWhere = (t, today) => t.repeat && t.due && t.due <= today ? 'next' : 'tomorrow'

export function closeDay(tasks = [], today, overrides = {}) {
  const patches = [], drops = []
  let someday = 0
  for (const t of tasks) {
    if (t.done || bucketOf(t, today) !== 'today') continue
    const o = overrides[t.id]
    if (o === 'drop' && !t.repeat) { drops.push(t.id); continue }
    let patch
    if (o === 'someday' && !t.repeat) { patch = { today: null, due: null, time: null }; someday++ }
    else if (leftoverWhere(t, today) === 'next') patch = { due: nextDue(t.repeat, t.due, today), today: null }
    else patch = snoozePatch(t, today)
    patches.push({ id: t.id, patch })
  }
  return { patches, drops, counts: { moved: patches.length - someday, someday, deleted: drops.length } }
}

/** adds one close's counts to the day's running sum */
export function mergeSum(prev, add) {
  const out = {}
  for (const k of ['moved', 'someday', 'deleted', 'planned']) out[k] = (prev?.[k] || 0) + (add?.[k] || 0)
  return out
}

/** the settings to save when the day is closed: a second close on the same day adds to the first one's numbers */
export function closeSum(settings, today, counts) {
  const base = settings?.taskShutdown === today ? settings.taskShutdownSum : null
  return { taskShutdown: today, taskShutdownSum: mergeSum(base, counts) }
}

/** Today's line once the day is closed: 'Day closed · 2 moved to tomorrow · 1 to Someday' (zero parts left out) */
export function closedLine(sum) {
  return ['Day closed', sum?.moved && `${sum.moved} moved to tomorrow`, sum?.someday && `${sum.someday} to Someday`].filter(Boolean).join(' · ')
}

export const TOP = 3

/**
 * Tomorrow's top 3, given the tasks as they will be once the leftovers are sorted: picks = planSuggestions
 * for tomorrow that are not on it yet, load = open tasks already on tomorrow, preselected = enough of the
 * best picks to make 3 (none when tomorrow is already full). exclude = ids already decided tonight (the leftovers).
 */
export function tomorrowPlan(tasks = [], today, exclude = []) {
  const tmr = plusDays(today, 1), skip = new Set(exclude)
  const on = t => !t.done && bucketOf(t, tmr) === 'today'
  const load = tasks.filter(on).length
  const picks = planSuggestions(tasks.filter(t => !on(t) && !skip.has(t.id)), tmr)
  return { picks, load, preselected: picks.slice(0, Math.max(0, TOP - load)).map(t => t.id) }
}
