// Close the day (pure, no React): what happens to each leftover task, tomorrow's top 3 and the day's
// running summary. Used by Shutdown.jsx and tests/shutdown.test.mjs.
import { bucketOf, nextDue, planSuggestions, plusDays, snoozePatch } from './taskDates.js'

/**
 * Everything "Close the day" does to today's leftovers. overrides = { [taskId]: 'someday' | 'drop' }.
 *  default:  moves to tomorrow (snoozePatch); a repeating task that is due skips to its next occurrence
 *  someday:  no plan, no due date, no time (repeating tasks need a due date, so they take the default)
 *  drop:     deleted (repeating tasks take the default: dropping one occurrence must never delete the series)
 * Returns { patches: [{ id, patch }], drops: [id], counts: { moved, deleted } }.
 */
/** where a leftover goes by default: 'next' = a due repeating task skips to its next occurrence, else 'tomorrow' */
export const leftoverWhere = (t, today) => t.repeat && t.due && t.due <= today ? 'next' : 'tomorrow'

export function closeDay(tasks = [], today, overrides = {}) {
  const patches = [], drops = []
  for (const t of tasks) {
    if (t.done || bucketOf(t, today) !== 'today') continue
    const o = overrides[t.id]
    if (o === 'drop' && !t.repeat) { drops.push(t.id); continue }
    let patch
    if (o === 'someday' && !t.repeat) patch = { today: null, due: null, time: null }
    else if (leftoverWhere(t, today) === 'next') patch = { due: nextDue(t.repeat, t.due, today), today: null }
    else patch = snoozePatch(t, today)
    patches.push({ id: t.id, patch })
  }
  return { patches, drops, counts: { moved: patches.length, deleted: drops.length } }
}

/** adds one close's counts to the day's running sum */
export function mergeCounts(prev, add) {
  const out = {}
  for (const k of ['moved', 'deleted', 'planned']) out[k] = (prev?.[k] || 0) + (add?.[k] || 0)
  return out
}

/** the settings to save when the day is closed: a second close on the same day adds to the first one's numbers */
export function closeSum(settings, today, counts) {
  const base = settings?.taskShutdown === today ? settings.taskShutdownSum : null
  return { taskShutdown: today, taskShutdownSum: mergeCounts(base, counts) }
}

/** 'You finished 3, moved 2 and planned 3 for tomorrow.' (parts that are 0 are left out) */
export function closedLine(done, moved, planned) {
  const p = [done && `finished ${done}`, moved && `moved ${moved}`, planned && `planned ${planned} for tomorrow`].filter(Boolean)
  if (!p.length) return 'Rest well. Tomorrow is a fresh page.'
  return `You ${p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p.at(-1) : p[0]}. Rest well.`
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
