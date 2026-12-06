// "Fit into my day" (pure, no React): place today's untimed tasks greedily, first-fit, in Today order
// into the gaps between timed tasks, then turn the placements into task patches.
import { dateOf, todayOrder } from './taskDates.js'
import { taskMinutes, schedulePatch, hmOf, isBusy } from './agenda.js'

const MIN = 60000, Q = 15 * MIN

/**
 * autoPlan({ tasks, items, today, now, focusLen, endHour = 22, buffer = 10, peak, dayStart = 0 }) -> { placed, leftover }
 * `tasks` are the untimed ones, `items` is agendaFor() output (its timed tasks and timed calendar events count as busy).
 * Starts are rounded up to :00/:15, never before now or `dayStart` (minutes from midnight, see planLoad dayStartFor); blocks end by endHour; `buffer` minutes are left
 * after every busy block and every placed block. `peak` ({ from, to } as 'HH:MM', optional): heavy tasks go inside it first. placed: [{ id, time, start, end }], leftover: [ids].
 */
export function autoPlan({ tasks = [], items = [], today, now = Date.now(), focusLen = 25, endHour = 22, buffer = 10, peak = null, dayStart = 0 } = {}) {
  const ds = dateOf(today).getTime(), from0 = ds + Math.max(0, dayStart) * MIN, cutoff = ds + endHour * 60 * MIN, gap = Math.max(0, buffer) * MIN
  const up = ms => ds + Math.ceil((ms - ds) / Q) * Q
  const busy = items.filter(isBusy).map(i => [i.start, i.end + gap])
  const at = hm => { const [h, m] = hm.split(':').map(Number); return ds + (h * 60 + m) * MIN }
  const fit = (dur, from, limit) => {
    let s = up(Math.max(now, from0, from))
    for (let hit; s + dur <= limit && (hit = busy.filter(([a, b]) => s < b && a < s + dur)).length;) s = up(Math.max(...hit.map(h => h[1])))
    return s + dur > limit ? -1 : s
  }
  const placed = [], leftover = []
  const put = (t, s, dur) => { placed.push({ id: t.id, time: hmOf(s), start: s, end: s + dur }); busy.push([s, s + dur + gap]) }
  const ordered = [...tasks].sort(todayOrder(today)), done = new Set()
  if (peak) { // heavy tasks (est >= 2 or important) take the peak window first, when free
    for (const t of ordered) {
      if (!(Number(t.est) >= 2 || t.important)) continue
      const dur = taskMinutes(t, focusLen) * MIN, s = fit(dur, at(peak.from), Math.min(cutoff, at(peak.to)))
      if (s >= 0) { put(t, s, dur); done.add(t.id) }
    }
  }
  for (const t of ordered) {
    if (done.has(t.id)) continue
    const dur = taskMinutes(t, focusLen) * MIN, s = fit(dur, 0, cutoff)
    if (s < 0) leftover.push(t.id); else put(t, s, dur)
  }
  return { placed: peak ? placed.sort((a, b) => a.start - b.start) : placed, leftover }
}

/** [{ id, patch }] for placements, via schedulePatch (see its due-date rule) */
export const applyPatches = (tasks = [], placed = [], today) =>
  placed.flatMap(p => { const t = tasks.find(x => x.id === p.id); return t ? [{ id: t.id, patch: schedulePatch(t, p.time, today) }] : [] })
