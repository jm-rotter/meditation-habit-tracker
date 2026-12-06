// Pure math for the Today summary card: one primary habits ring, Mind and Focus as small numbers.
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
