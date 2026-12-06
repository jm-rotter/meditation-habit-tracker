import { addDays, dayKey, parseKey } from './store.js'
import { isScheduled, isSkipped, scheduleOf } from './habitStats.js'

export const SLIP_MISSES = 3, SLIP_SNOOZE_DAYS = 7
const LOOKBACK = 30

/** habits with 3+ scheduled days missed since their last tick. Rest and paused days neither count nor break the run.
 *  done = (habit, key) => boolean. Today is still open, so it never counts. Weekly-count habits are not judged by day. */
export function habitSlip(habits, done, today = dayKey()) {
  const out = []
  for (const h of habits || []) {
    if (scheduleOf(h).type === 'weekly') continue
    if (h.pausedUntil && h.pausedUntil >= today) continue
    if (h.slipDismissed && dayKey(addDays(parseKey(h.slipDismissed), SLIP_SNOOZE_DAYS)) > today) continue
    const first = h.created || today
    let missed = 0
    for (let i = 1; i <= LOOKBACK; i++) {
      const k = dayKey(addDays(parseKey(today), -i))
      if (k < first || done(h, k)) break
      if (isScheduled(h, k) && !isSkipped(h, k)) missed++
    }
    if (missed >= SLIP_MISSES) out.push({ id: h.id, missed })
  }
  return out.sort((a, b) => b.missed - a.missed)
}

/** the habit currently paused (through today or later), so the card can offer Resume; old data has no pause fields */
export const pausedHabit = (habits, today = dayKey()) => (habits || []).find(h => h.pausedUntil && h.pausedUntil >= today) || null
