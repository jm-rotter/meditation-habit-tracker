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
const done = { id: 'd', title: 'y', done: true, due: D, doneAt: at(9).getTime() }
const done2 = { ...done, id: 'd2' }
const hab = [{ id: 'h', created: '2026-11-01' }]
const s = (now, tasks, sd, dd, extra = {}) => dayClose(now, { tasks, habits: [], ...extra }, sd, dd)

eq('3 open at 18:00', s(at(18), open(3)), { show: true, closed: false, open: 3, label: 'A quiet day. Rest well.', action: 'Close the day' })
eq('label is the recap line', s(at(20), [done, done2, ...open(2)], undefined, undefined, { habits: hab, habitDone: () => true, focusByDay: { [D]: 50 } }).label, '2 done · 1 of 1 habit · 50m focus')
eq('1 open at 23:59', s(at(23, 59), open(1)).open, 1)
eq('hidden at 17:59', s(at(17, 59), open(3)).show, false)
eq('hidden at 00:00', s(new Date(2026, 11, 7, 0, 0), open(3)).show, false)
eq('nothing at all', s(at(20), []).show, false)
eq('shutdown ran yesterday', s(at(20), open(3), '2026-12-05').show, true)
eq('dismissed today', s(at(20), open(3), undefined, D).show, false)
eq('dismissed yesterday', s(at(20), open(3), undefined, '2026-12-05').show, true)
eq('old backup: undefined fields', s(at(20), open(2), undefined, undefined).show, true)
eq('old backup: null fields', s(at(20), open(2), null, null).show, true)
eq('all done', s(at(20), [done]), { show: true, closed: false, open: 0, label: '1 done', action: 'Close the day' })
eq('all done but dismissed', s(at(20), [done], undefined, D).show, false)
eq('future task is not open', s(at(20), [{ id: 'f', due: '2026-12-09' }]).show, false)
eq('focus only still shows', s(at(20), [], undefined, undefined, { focusByDay: { [D]: 30 } }).label, '30m focus')
eq('overdue counts as open', s(at(20), [{ id: 'f', due: '2026-12-01' }]).open, 1)


// after closing: one quiet line, never the nudge; 'Close again' only while tasks are still on today
const sum = { settings: { taskShutdown: D, taskShutdownSum: { moved: 2, someday: 0, deleted: 0, planned: 1 } } }
eq('closed, all sorted', s(at(21), [done], D, undefined, sum), { show: true, closed: true, open: 0, label: 'Day closed · 2 moved to tomorrow', action: '' })
eq('closed, tasks still on today', s(at(21), [done, ...open(2)], D, undefined, sum), { show: true, closed: true, open: 2, label: 'Day closed · 2 moved to tomorrow', action: 'Close again' })
eq('closed, no sum saved', s(at(21), [], D).label, 'Day closed')
eq('closed line ignores the dismissal', s(at(21), [], D, D, sum).show, true)
eq('open nudge is not closed', s(at(20), open(3)).closed, false)
eq('closed yesterday is a new day', s(at(20), open(3), '2026-12-05', undefined, sum).closed, false)

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
