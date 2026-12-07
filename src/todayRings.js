// Pure math for the Today summary card: one primary habits ring, Mind and Focus as small numbers.
import { groupHabits } from './habitGroups.js'
export function summarize({ habits, mindMin = 0, focusMin = 0, streak = 0, mindGoal = 10, focusGoal = 50 } = {}) {
  const done = habits?.done || 0, total = habits?.total || 0
  return {
    primary: { done, total, pct: total ? Math.round(done / total * 100) : 0 },
    small: [
      { label: 'Mind', value: String(Math.round(mindMin)), goal: `/${mindGoal}m`, tab: 'mind' },
      { label: 'Focus', value: String(Math.round(focusMin)), goal: `/${focusGoal}m`, tab: 'focus' },
    ],
    showStreak: streak > 0,
  }
}

/** part of day for an hour (same split as habitGroups' reminder times) */
export const partNow = hour => (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening')

/** Today's habit card: open, due habits (current part of day, then anytime, then the rest in day order); done ones only counted. { show, more, done } */
export function todayHabits(habits, key, { done, weekStart = 1, hour = new Date().getHours(), max = 5 }) {
  const g = groupHabits(habits, key, { done, weekStart }), now = partNow(hour), rank = p => (p === now ? 0 : p === 'any' ? 1 : 2)
  const open = [...g.parts].sort((a, b) => rank(a.part) - rank(b.part)).flatMap(p => p.habits)
  return { show: open.slice(0, max), more: Math.max(0, open.length - max), done: g.done.length }
}
