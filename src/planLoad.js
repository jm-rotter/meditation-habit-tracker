// Pure "how much did I plan for today?" maths (no React, so node tests can import it).
import { bucketOf, completionsOf, keyOf } from './taskDates.js'

export const DAY_END_HOUR = 22   // planning horizon: 10 pm
export const BREAK_SHARE = 0.25  // a quarter of the free time goes to breaks, meals, life

/** a focus entry counts as a round when it ran to the end, or nearly (>= 80% of a round) */
export const isRound = (f, focusLen = 25) => !!f.completed || (f.minutes || 0) >= focusLen * 0.8
const estOf = t => (Number.isFinite(t.est) && t.est > 0 ? Math.round(t.est) : 1)
const toDate = now => (now instanceof Date ? now : new Date(now ?? Date.now()))

/** focus minutes left before DAY_END_HOUR, minus the break share (0 once it's late) */
export function availableMinutes(now = new Date()) {
  const d = toDate(now), end = new Date(d)
  end.setHours(DAY_END_HOUR, 0, 0, 0)
  const free = Math.max(0, (end - d) / 60000)
  return Math.floor(free * (1 - BREAK_SHARE))
}

/**
 * Today's planned focus load.
 * tasks      open tasks in the Today bucket
 * rounds     their estimated focus rounds (est, 1 when unset), plus the rounds of tasks finished
 *            today with focus, so completing a task never makes today's progress go backwards
 * doneRounds today's focus rounds on those tasks (an open task counts at most its estimate)
 * leftRounds rounds still to do; leftMin = leftRounds x focusLen
 * availMin   minutes from now until 10 pm, minus 25% for breaks; over = leftMin > availMin
 */
export function planLoad({ tasks = [], focus = [], today = keyOf(), focusLen = 25, now = Date.now() } = {}) {
  const len = focusLen > 0 ? focusLen : 25
  const done = new Map() // task id -> today's rounds
  for (const f of focus) {
    if (!f?.taskId || (f.date || (f.ts && keyOf(new Date(f.ts)))) !== today || !isRound(f, len)) continue
    done.set(f.taskId, (done.get(f.taskId) || 0) + 1)
  }
  const finishedToday = t => completionsOf(t).some(ts => keyOf(new Date(ts)) === today)
  let n = 0, rounds = 0, doneRounds = 0, leftRounds = 0
  for (const t of tasks) {
    const est = estOf(t), did = done.get(t.id) || 0
    if (!t.done && bucketOf(t, today) === 'today') {
      n++; rounds += est; doneRounds += Math.min(did, est); leftRounds += Math.max(0, est - did)
    } else if (finishedToday(t)) {
      // done today (or a repeating task rolled forward): counts as fully done, but only when it got
      // focus today, so ticking off quick chores doesn't inflate the planned rounds
      const full = Math.max(est, did)
      if (did > 0) { rounds += full; doneRounds += full }
    }
  }
  const leftMin = leftRounds * len, availMin = availableMinutes(now)
  return { tasks: n, rounds, doneRounds, leftRounds, leftMin, availMin, over: leftMin > availMin }
}

const WAKE_DEFAULT = 7 * 60, NIGHTS = 14
const minOf = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }
const median = xs => { const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : Math.round((s[i - 1] + s[i]) / 2) }

/**
 * when today's plan may start, in minutes from midnight: max(now, wake). Wake is today's sleep entry,
 * else the median wake of the last 14 nights, else 07:00. `sleep` is the sleep store ({ [wakeDayKey]: { wake } }).
 */
export function dayStartFor({ sleep = {}, now = Date.now() } = {}) {
  const today = keyOf(new Date(now)), mine = sleep?.[today]?.wake
  const past = Object.keys(sleep || {}).filter(k => k < today && sleep[k]?.wake > 0).sort().slice(-NIGHTS)
  const wake = mine > 0 ? minOf(mine) : past.length ? median(past.map(k => minOf(sleep[k].wake))) : WAKE_DEFAULT
  return Math.max(minOf(now), wake)
}
