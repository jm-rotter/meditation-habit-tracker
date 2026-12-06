import { sessionSummary, parkedTitle, presetIndexFor } from '../src/focusSession.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

const S = 1000
const f = (minutes, completed, ts, taskId = null) => ({ minutes, completed, ts, taskId })

eq('empty focus', sessionSummary({ focus: [], startedAt: S, taskId: '' }), { minutes: 0, rounds: 0, early: 0 })
eq('undefined input', sessionSummary(), { minutes: 0, rounds: 0, early: 0 })
eq('completed vs early', sessionSummary({ focus: [f(25, true, 2000), f(10, false, 3000)], startedAt: S, taskId: '' }), { minutes: 35, rounds: 1, early: 1 })
eq('ignores before startedAt', sessionSummary({ focus: [f(25, true, 500), f(25, true, 1000), f(5, false, 1500)], startedAt: S, taskId: '' }), { minutes: 30, rounds: 1, early: 1 })
eq('missing taskId matches untasked entries only', sessionSummary({ focus: [f(25, true, 2000), f(25, true, 2100, 'a')], startedAt: S }), { minutes: 25, rounds: 1, early: 0 })
eq('taskId filters', sessionSummary({ focus: [f(25, true, 2000), f(20, true, 2100, 'a')], startedAt: S, taskId: 'a' }), { minutes: 20, rounds: 1, early: 0 })
eq('entry without ts is ignored', sessionSummary({ focus: [{ minutes: 25, completed: true }], startedAt: S, taskId: '' }), { minutes: 0, rounds: 0, early: 0 })

eq('parkedTitle trims', parkedTitle('  email Sam  '), 'email Sam')
eq('parkedTitle whitespace', parkedTitle('   \n '), '')
eq('parkedTitle undefined', parkedTitle(), '')
eq('parkedTitle caps at 120', parkedTitle('x'.repeat(200)).length, 120)
eq('parkedTitle collapses inner newlines', parkedTitle('a\nb'), 'a b')

const P = [[25, 5], [50, 10], [90, 15]]
eq('preset 25', presetIndexFor(25, P), 0)
eq('preset 50', presetIndexFor(50, P), 1)
eq('preset 90', presetIndexFor(90, P), 2)
eq('custom 40', presetIndexFor(40, P), 3)
eq('undefined -> 0', presetIndexFor(undefined, P), 0)
eq('null -> 0', presetIndexFor(null, P), 0)

console.log(`focusSession: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
