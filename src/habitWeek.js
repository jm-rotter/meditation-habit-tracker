import { isPaused, isScheduled, scheduleOf, WEEKDAYS } from './habitStats.js'
import { countOn, goalOf } from './habitAmount.js'
import { PARTS, partOf, weekRing } from './habitGroups.js'
import { addDays, dayKey, parseKey } from './store.js'

// The Habits week view: every habit and its last 7 days. Pure: habits + today -> rows.
// Cell states: done | part (amount started) | rest | paused | off (not scheduled) | open (today, still due)
// | missed | before (the habit didn't exist yet; inert).

const lastWeek = today => Array.from({ length: 7 }, (_, i) => dayKey(addDays(parseKey(today), i - 6)))
/** first day of the habit: creation day or its earliest tick */
const startOf = h => [h.created, ...Object.keys(h.done || {})].filter(Boolean).sort()[0] || ''

function stateOf(h, k, today, d, s, weekMet) {
  if (d(k)) return 'done'
  if (isPaused(h, k)) return 'paused'
  if (h.skip?.[k]) return 'rest'
  if (goalOf(h) && countOn(h, k) > 0) return 'part'
  if (s.type === 'weekly') return k === today && !weekMet ? 'open' : 'off'
  if (!isScheduled(h, k)) return 'off'
  return k === today ? 'open' : 'missed'
}

/** [{ id, part, cells: [{ k, state }], n, of }] in part-of-day order. done: (habit, key) => boolean.
 *  n/of: scheduled days done / scheduled days in the 7 (rest, paused and earlier days left out);
 *  weekly habits: ticks in the 7 days shown (capped) against the target, so the count matches the cells;
 *  whether today is still due follows the calendar week like the board. */
export function weekRows(habits, today, { done, weekStart = 1 }) {
  const keys = lastWeek(today)
  const rows = habits.map(h => {
    const d = k => done(h, k), s = scheduleOf(h), start = startOf(h)
    const ring = s.type === 'weekly' && weekRing(h, d, today, weekStart)
    const cells = keys.map(k => ({ k, state: k < start ? 'before' : stateOf(h, k, today, d, s, ring && ring.n >= ring.of) }))
    let n = 0, of = 0
    if (ring) { of = ring.of; n = Math.min(of, cells.filter(c => c.state === 'done').length) }
    else for (const c of cells) {
      if (!isScheduled(h, c.k) || ['before', 'rest', 'paused'].includes(c.state)) continue
      of++
      if (c.state === 'done') n++
    }
    return { id: h.id, part: partOf(h), cells, n, of }
  })
  return PARTS.flatMap(p => rows.filter(r => r.part === p))
}

/** 'Run done' / 'Run unticked' for today, 'Run · Tue done' for an earlier day */
export const cellToast = (name, k, today, on) =>
  `${name}${k === today ? '' : ` · ${WEEKDAYS[parseKey(k).getDay()]}`} ${on ? 'done' : 'unticked'}`
