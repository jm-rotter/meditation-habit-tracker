import { summarize } from '../src/todayRings.js'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const h = (done, total) => ({ done, total })
const base = { habits: h(2, 4), mindMin: 3.4, focusMin: 25.6, streak: 5, mindGoal: 10, focusGoal: 50 }
eq('primary math', summarize(base).primary, { done: 2, total: 4, pct: 50 })
eq('small numbers', summarize(base).small, [
  { label: 'Mind', value: '3', goal: '/10m', tab: 'mind' },
  { label: 'Focus', value: '26', goal: '/50m', tab: 'focus' }])
eq('streak shown', summarize(base).showStreak, true)
eq('streak 0 hidden', summarize({ ...base, streak: 0 }).showStreak, false)
eq('zero habits', summarize({ ...base, habits: h(0, 0) }).primary, { done: 0, total: 0, pct: 0 })
eq('all done', summarize({ ...base, habits: h(3, 3) }).primary.pct, 100)
eq('rounds', summarize({ ...base, habits: h(1, 3) }).primary.pct, 33)
eq('missing input', summarize({}).primary, { done: 0, total: 0, pct: 0 })
console.log(`todayRings: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
