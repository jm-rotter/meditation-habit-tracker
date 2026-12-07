import { isPaused, WEEKDAYS } from './habitStats.js'
import { parseKey } from './store.js'

/** weekly review: the habit with the best rate (first wins ties), or null when nothing was kept.
 *  rates: [{ id, rate }] */
export function pickTopHabit(rates) {
  let best = null
  for (const r of rates || []) if (r && r.rate > 0 && (!best || r.rate > best.rate)) best = r
  return best
}

/** habit details: should the rest-day button show for this day? stats = { due, done } (isDue / habitDone).
 *  A rested or paused day stays visible so it can be undone / shows its state. */
export const canRest = (h, key, stats = {}) =>
  !!(h?.skip?.[key] || isPaused(h, key) || (stats.due && !stats.done))

/** 'Paused until Mon' while paused on key, else null */
export const pausedLabel = (h, key) => isPaused(h, key) ? `Paused until ${WEEKDAYS[parseKey(h.pausedUntil).getDay()]}` : null
