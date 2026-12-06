import { dayClose } from '../src/dayClose.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const D = '2026-12-06'
const at = (h, m = 0) => new Date(2026, 11, 6, h, m)
const open = n => Array.from({ length: n }, (_, i) => ({ id: 'o' + i, title: 'x', due: D }))
const done = { id: 'd', title: 'y', done: true, due: D, doneAt: at(9).getTime(), completions: [at(9).getTime()] }
const s = (now, tasks, sd, dd) => dayClose(now, tasks, sd, dd)

eq('3 open at 18:00', s(at(18), open(3)), { show: true, open: 3, label: '3 still on today. Wrap up the day' })
eq('1 open at 23:59', s(at(23, 59), open(1)).label, '1 still on today. Wrap up the day')
eq('hidden at 17:59', s(at(17, 59), open(3)).show, false)
eq('hidden at 00:00', s(new Date(2026, 11, 7, 0, 0), open(3)).show, false)
eq('nothing at all', s(at(20), []).show, false)
eq('shutdown ran today', s(at(20), open(3), D).show, false)
eq('shutdown ran yesterday', s(at(20), open(3), '2026-12-05').show, true)
eq('dismissed today', s(at(20), open(3), undefined, D).show, false)
eq('dismissed yesterday', s(at(20), open(3), undefined, '2026-12-05').show, true)
eq('old backup: undefined fields', s(at(20), open(2), undefined, undefined).show, true)
eq('old backup: null fields', s(at(20), open(2), null, null).show, true)
eq('all done', s(at(20), [done]), { show: true, open: 0, label: 'All done. Close the day' })
eq('all done but shut down', s(at(20), [done], D).show, false)
eq('all done but dismissed', s(at(20), [done], undefined, D).show, false)
eq('future task is not open', s(at(20), [{ id: 'f', due: '2026-12-09' }]).show, false)
eq('overdue counts as open', s(at(20), [{ id: 'f', due: '2026-12-01' }]).open, 1)

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
