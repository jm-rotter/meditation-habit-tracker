import { dayKey } from './store.js'

// Habits you count ("3 of 8 glasses"). Additive data on a habit:
//   h.goal = { n: 2..50, unit: 'glasses' } (absent/null: a plain yes/no habit)
//   h.counts = { 'YYYY-MM-DD': number }
// h.done[k] stays the source of truth for "done" (set when the count reaches n), so streaks,
// Weekly, Mood patterns and badges work unchanged. A reminder's Done only sets done[k]: countOn then reads n.

export const GOAL_MIN = 2, GOAL_MAX = 50, COUNT_MAX = 99, UNIT_MAX = 16

/** { n, unit } for an amount habit, else null. Auto-tracked habits never count amounts. */
export function goalOf(h) {
  const g = h?.goal
  if (!g || h.auto) return null
  const n = Math.floor(Number(g.n))
  if (!(n >= GOAL_MIN)) return null
  return { n: Math.min(GOAL_MAX, n), unit: String(g.unit ?? '').trim().slice(0, UNIT_MAX).trim() || 'times' }
}

/** the count on day k: a done day counts at least the goal (1 for plain habits) */
export function countOn(h, k) {
  const c = h?.counts?.[k] || 0
  return h?.done?.[k] ? Math.max(c, goalOf(h)?.n || 1) : c
}

const minuteNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }

/** the patch that sets day k to `count`: done exactly when count >= n; time-of-day only when today newly becomes done */
function setCount(h, k, count, n, { today = dayKey(), nowMin } = {}) {
  const c = Math.max(0, Math.min(COUNT_MAX, Math.round(count)))
  const counts = { ...h.counts }, done = { ...h.done }, at = { ...h.at }
  if (c > 0) counts[k] = c; else delete counts[k]
  if (c >= n) {
    if (!h.done?.[k] && k === today) at[k] = nowMin ?? minuteNow()
    done[k] = true
  } else { delete done[k]; delete at[k] }
  return { counts, done, at }
}

/** add `delta` steps on day k (clamped 0..99). {} for habits without a goal. */
export function stepPatch(h, k, delta, opts = {}) {
  const g = goalOf(h)
  return g ? setCount(h, k, countOn(h, k) + delta, g.n, opts) : {}
}

/** mark day k fully done (count = at least n) or clear it */
export function fullPatch(h, k, on, opts = {}) {
  const g = goalOf(h)
  return g ? setCount(h, k, on ? Math.max(countOn(h, k), g.n) : 0, g.n, opts) : {}
}

/** '3/8 glasses', or '' for plain habits */
export const amountLabel = (h, k) => { const g = goalOf(h); return g ? `${countOn(h, k)}/${g.n} ${g.unit}` : '' }
