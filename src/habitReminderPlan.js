import { addDays, dayKey, parseKey } from './store.js'
import { isPaused, isScheduled, isSkipped } from './habitStats.js'
import { holdAt } from './digest.js'

// Habit reminders as one-off notifications for the next few days, only while the habit is still open:
// due, not done (auto-tracking counts), not rested, not paused. Ids live in 50000–89999: a slot of 10
// per habit (stable, from its id), + the day offset 0–2.
const MIN_ID = 50000, SLOTS = 4000
export const REST_CAP = 4 // rest days per 30 days, as in habit details
const hash = s => { let x = 7; for (const c of String(s)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0; return x }
const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '')

/** habit id → its first notification id (slot of 10), for habits with a reminder time */
function baseIds(habits) {
  const used = new Set(), out = new Map()
  for (const h of habits.filter(h => isTime(h.remind)).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    let slot = hash(h.id) % SLOTS
    while (used.has(slot)) slot = (slot + 1) % SLOTS // resolve rare collisions deterministically
    used.add(slot)
    out.set(h.id, MIN_ID + slot * 10)
  }
  return out
}

/** of the reminder ids showing in the tray, those to clear: habit done, rested or paused today, or gone */
export function closedToday(ids, habits, habitDone, today) {
  const byBase = new Map([...baseIds(habits)].map(([id, b]) => [b, habits.find(h => h.id === id)]))
  return ids.filter(id => { const h = byBase.get(id - ((id - MIN_ID) % 10)); return !h || habitDone(h, today) || isSkipped(h, today) })
}

/** [{ id, at (ms), habitId, day ('YYYY-MM-DD' it is about), body }] sorted by time.
 *  isDue = habitStats.isDue; quiet = { from, to } or null. A reminder held past midnight by quiet hours
 *  is about the day it lands on. */
export function reminderPlan({ habits, habitDone, isDue, now = new Date(), quiet = null, days = 3, weekStart = 1 }) {
  const out = [], bases = baseIds(habits)
  for (const h of habits.filter(h => bases.has(h.id))) {
    const [hour, minute] = h.remind.split(':').map(Number), done = k => habitDone(h, k)
    // from yesterday: its reminder may be held into this morning; i = the day it lands on, 0…days-1
    for (let d = -1; d < days; d++) {
      const at = holdAt(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hour, minute), quiet), day = dayKey(at)
      const i = Math.round((parseKey(day) - parseKey(dayKey(now))) / 864e5)
      if (i < 0 || i >= days || at <= now || done(day) || !isDue(h, day, done, { weekStart })) continue
      out.push({ id: bases.get(h.id) + i, at: +at, habitId: h.id, day, body: `${h.icon} ${h.name} · still open today` })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** rest days used in the 30 days ending at key (shared with the Rest today button in habit details) */
export function restsIn30(h, done, key = dayKey()) {
  const end = new Date(`${key}T12:00`), last30 = Array.from({ length: 30 }, (_, i) => dayKey(addDays(end, -i)))
  return last30.filter(k => isSkipped(h, k) && !isPaused(h, k) && !done(k) && isScheduled(h, k)).length
}

/** "Not today": { skip } marking key as a rest day, or null when REST_CAP rest days were used in the last 30 */
export function notTodayPatch(h, key, done) {
  return restsIn30(h, done, key) >= REST_CAP ? null : { skip: { ...h.skip, [key]: true } }
}
