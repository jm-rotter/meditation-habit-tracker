// What the Focus picker should say when nothing is suggested.
// picks: suggested tasks shown (include the "continue" task); openTasks: all open tasks.
export function focusHint({ picks = [], openTasks = [] } = {}) {
  if (picks.length) return null
  return { kind: openTasks.length ? 'pick' : 'add' }
}
