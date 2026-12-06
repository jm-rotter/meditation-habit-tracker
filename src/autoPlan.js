// "Fit into my day" (pure, no React): place today's untimed tasks greedily, first-fit, in Today order
// into the gaps between timed tasks, then turn the placements into task patches.
import { dateOf, todayOrder } from './taskDates.js'
import { taskMinutes, schedulePatch, hmOf, isBusy } from './agenda.js'

const MIN = 60000, Q = 15 * MIN

/**
 * autoPlan({ tasks, items, today, now, focusLen, endHour = 22, buffer = 10 }) -> { placed, leftover }
 * `tasks` are the untimed ones, `items` is agendaFor() output (its timed tasks and timed calendar events count as busy).
 * Starts are rounded up to :00/:15, never before now; blocks end by endHour; `buffer` minutes are left
 * after every busy block and every placed block. placed: [{ id, time, start, end }], leftover: [ids].
 */
export function autoPlan({ tasks = [], items = [], today, now = Date.now(), focusLen = 25, endHour = 22, buffer = 10 } = {}) {
  const ds = dateOf(today).getTime(), cutoff = ds + endHour * 60 * MIN, gap = Math.max(0, buffer) * MIN
  const up = ms => ds + Math.ceil((ms - ds) / Q) * Q
  const busy = items.filter(isBusy).map(i => [i.start, i.end + gap])
  const placed = [], leftover = []
  for (const t of [...tasks].sort(todayOrder(today))) {
    const dur = taskMinutes(t, focusLen) * MIN
    let s = up(Math.max(now, ds))
    for (let hit; s + dur <= cutoff && (hit = busy.filter(([a, b]) => s < b && a < s + dur)).length;) s = up(Math.max(...hit.map(h => h[1])))
    if (s + dur > cutoff) { leftover.push(t.id); continue }
    placed.push({ id: t.id, time: hmOf(s), start: s, end: s + dur })
    busy.push([s, s + dur + gap])
  }
  return { placed, leftover }
}

/** [{ id, patch }] for placements, via schedulePatch (see its due-date rule) */
export const applyPatches = (tasks = [], placed = [], today) =>
  placed.flatMap(p => { const t = tasks.find(x => x.id === p.id); return t ? [{ id: t.id, patch: schedulePatch(t, p.time, today) }] : [] })
