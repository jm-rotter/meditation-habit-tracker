import { partNow, summarize, todayHabits } from '../src/todayRings.js'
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

// Today's habit card: open, due habits only, current part of day first, at most 5
const K = '2026-12-02' // Wednesday
const H = (id, x = {}) => ({ id, name: id, done: {}, ...x })
const doneFn = (h, k) => !!h.done[k]
const ids = r => ({ show: r.show.map(x => x.id), more: r.more, done: r.done })
const list = (habits, hour, max) => ids(todayHabits(habits, K, { done: doneFn, hour, max }))
eq('partNow: morning before noon', partNow(11), 'morning')
eq('partNow: afternoon 12-16', [partNow(12), partNow(16)], ['afternoon', 'afternoon'])
eq('partNow: evening from 17', partNow(17), 'evening')
eq('done habits never take a slot', list([H('a', { done: { [K]: true } }), H('b')], 9), { show: ['b'], more: 0, done: 1 })
eq('current part first, then anytime, then the rest in day order', list([H('m', { part: 'morning' }), H('a', { part: 'afternoon' }), H('x'), H('e', { part: 'evening' })], 18), { show: ['e', 'x', 'm', 'a'], more: 0, done: 0 })
eq('not-due habits left out', list([H('sun', { schedule: { type: 'days', days: [0] } }), H('b')], 9), { show: ['b'], more: 0, done: 0 })
const fifteen = Array.from({ length: 15 }, (_, i) => H('h' + i, i < 4 ? { done: { [K]: true } } : {}))
eq('15 habits: 5 shown, the rest counted', list(fifteen, 9), { show: ['h4', 'h5', 'h6', 'h7', 'h8'], more: 6, done: 4 })
eq('max defaults to 5', todayHabits(fifteen, K, { done: doneFn, hour: 9 }).show.length, 5)
eq('no habits', list([], 9), { show: [], more: 0, done: 0 })
console.log(`todayRings: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
