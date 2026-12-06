import { isDue, isSkipped, scheduleOf, weekKeys } from './habitStats.js'
import { parseKey } from './store.js'

// The Habits board: today's habits grouped by part of day. Pure: habits + day -> groups.
// h.part = 'morning' | 'afternoon' | 'evening' | 'any' (set in the editor); without it the part is inferred.

export const PARTS = ['morning', 'afternoon', 'evening', 'any']
export const PART_LABEL = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Anytime' }

const byClock = t => { const h = parseInt(t, 10); return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening' }
const HINTS = [[/\b(morning|breakfast|sunrise|wake)/i, 'morning'], [/\b(lunch|afternoon|midday)/i, 'afternoon'], [/\b(evening|night|bed|bedtime|dinner)/i, 'evening']]

/** part of day: explicit h.part, else the reminder time, auto-tracking type or a word in the name */
export function partOf(h) {
  if (PARTS.includes(h.part)) return h.part
  if (h.remind) return byClock(h.remind)
  if (h.auto === 'wake' || h.auto === 'sleep') return 'morning'
  if (h.auto === 'night') return 'evening'
  return HINTS.find(([re]) => re.test(h.name || ''))?.[1] || 'any'
}

/** { parts: [{ part, habits }] due and not done (empty parts left out), done: done today, later: not due today } */
export function groupHabits(habits, key, { done, weekStart = 1 }) {
  const parts = Object.fromEntries(PARTS.map(p => [p, []])), out = { done: [], later: [] }
  for (const h of habits) {
    const d = k => done(h, k)
    if (d(key)) out.done.push(h)
    else if (!isDue(h, key, d, { weekStart })) out.later.push(h)
    else parts[partOf(h)].push(h)
  }
  return { parts: PARTS.filter(p => parts[p].length).map(part => ({ part, habits: parts[part] })), ...out }
}

/** this week's progress for the tile ring: { n done, of target }; rest days leave the target */
export function weekRing(h, done, key, weekStart = 1) {
  const keys = weekKeys(key, weekStart), s = scheduleOf(h)
  const n = keys.filter(done).length
  if (s.type === 'weekly') return { n: Math.min(n, s.count), of: s.count }
  const on = keys.filter(k => (s.type !== 'days' || s.days.includes(parseKey(k).getDay())) && (done(k) || !isSkipped(h, k)))
  return { n: on.filter(done).length, of: on.length }
}

/** move id one step (dir -1 up, +1 down) in an ordered id list */
export function moveId(ids, id, dir) {
  const i = ids.indexOf(id), j = i + dir
  if (i < 0 || j < 0 || j >= ids.length) return ids
  const l = [...ids];[l[i], l[j]] = [l[j], l[i]]
  return l
}
