import { focusHint } from '../src/focusHint.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const t = (id, due) => ({ id, title: id, due, done: false })

eq('no tasks at all asks to add one', focusHint({ picks: [], openTasks: [] }), { kind: 'add' })
eq('missing inputs do not crash', focusHint({}), { kind: 'add' })
eq('open tasks all due beyond 7 days are not suggested: pick', focusHint({ picks: [], openTasks: [t('a', '2027-02-01'), t('b', '2027-03-01')] }), { kind: 'pick' })
eq('normal picks show no hint', focusHint({ picks: [t('a', '2026-12-06')], openTasks: [t('a', '2026-12-06'), t('b', null)] }), null)
eq('a continue task alone (picks empty) is passed as picks: no hint', focusHint({ picks: [t('c')], openTasks: [t('c')] }), null)
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
