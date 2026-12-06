import { dayRecap } from '../src/dayRecap.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const D = '2026-12-06'
const at = (h) => new Date(2026, 11, 6, h).getTime()
const ticks = h => (hh, k) => !!h[hh.id]?.[k]
const habits = [{ id: 'h1', created: '2026-11-01' }, { id: 'h2', created: '2026-11-01' }, { id: 'h3', created: '2026-11-01', schedule: { type: 'days', days: [1] } }] // h3 only Mondays (D is a Sunday)
const mk = (o = {}) => ({ tasks: [], habits, habitDone: ticks({ h1: { [D]: true } }), focusByDay: {}, phone: { days: {} }, moods: {}, settings: {}, ...o })

eq('quiet day', dayRecap({ tasks: [], habits: [], habitDone: () => false }, D).line, 'A quiet day. Rest well.')
eq('missing everything does not throw', dayRecap({}, D).line, 'A quiet day. Rest well.')
eq('missing phone/sleep', dayRecap({ tasks: [], habits: [], phone: undefined, sleep: undefined }, D).phoneMs, null)

const tasks = [
  { id: 'a', title: 'A', done: true, doneAt: at(9) },
  { id: 'b', title: 'B', done: true, doneAt: at(10) },
  { id: 'c', title: 'C', done: true, doneAt: at(11) },
  { id: 'old', title: 'Old', done: true, doneAt: new Date(2026, 11, 5, 9).getTime() },
  { id: 'r', title: 'Repeat', due: '2026-12-07', completions: [at(8)], repeat: { every: 'day' } },
  { id: 'l1', title: 'Left', due: D },
  { id: 'l2', title: 'Late', due: '2026-12-01' },
  { id: 'f', title: 'Future', due: '2026-12-09' },
]
const r = dayRecap(mk({ tasks, focusByDay: { [D]: 50 } }), D)
eq('done counts completions incl. repeating', r.done, 4)
eq('habits: h3 not due', [r.habitsDone, r.habitsDue], [1, 2])
eq('focus', r.focusMin, 50)
eq('leftovers', r.leftovers.map(t => t.id), ['l1', 'l2'])
eq('line', r.line, '4 done · 1 of 2 habits · 50m focus')
eq('line with nothing but habits', dayRecap(mk(), D).line, '1 of 2 habits')
eq('no habits due: no habit part', dayRecap(mk({ habits: [], tasks: tasks.slice(0, 3) }), D).line, '3 done')
eq('focus hours', dayRecap(mk({ habits: [], focusByDay: { [D]: 95 } }), D).line, '1h 35m focus')
eq('leftovers alone stay quiet', dayRecap(mk({ habits: [], tasks: [tasks[5]] }), D).line, 'A quiet day. Rest well.')
eq('paused habit is not due', dayRecap(mk({ habits: [...habits, { id: 'p', created: '2026-11-01', pausedFrom: '2026-12-01', pausedUntil: '2026-12-10' }] }), D).habitsDue, 2)
eq('week starting Sunday still works', dayRecap(mk({ settings: { weekStartsMonday: false } }), D).habitsDue, 2)
eq('habit ticked, none due-done', dayRecap(mk({ habitDone: () => false }), D).line, 'A quiet day. Rest well.')

const ph = dayRecap(mk({ phone: { days: { [D]: { available: true, totalMs: 7200000 } } } }), D)
eq('phone ms', ph.phoneMs, 7200000)
eq('phone unavailable', dayRecap(mk({ phone: { days: { [D]: { available: false, totalMs: 5 } } } }), D).phoneMs, null)
eq('mood', dayRecap(mk({ moods: { [D]: 4 } }), D).mood, 4)
eq('mood missing', dayRecap(mk(), D).mood, null)

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
