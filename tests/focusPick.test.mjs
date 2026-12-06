import { upNext, focusByTask, toggleSub } from '../src/focusPick.js'

const TODAY = '2026-12-06'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ids = r => ({ cont: r.cont?.id ?? null, picks: r.picks.map(t => t.id) })

// empty data never crashes
eq('empty', ids(upNext([], [], TODAY)), { cont: null, picks: [] })
eq('undefined args', ids(upNext(undefined, undefined, TODAY)), { cont: null, picks: [] })
eq('empty stats', focusByTask([], []), [])
eq('undefined stats', focusByTask(), [])

const tasks = [
  { id: 'a', title: 'Late report', due: '2026-12-04', done: false, created: 1 },
  { id: 'b', title: 'Call dentist', due: TODAY, time: '15:30', done: false, created: 2 },
  { id: 'c', title: 'Planned today', today: TODAY, done: false, created: 3 },
  { id: 'd', title: 'Done today', due: TODAY, done: true, created: 4 },
  { id: 'e', title: 'Important someday', important: true, done: false, created: 5 },
  { id: 'f', title: 'Due in 3 days', due: '2026-12-09', done: false, created: 6 },
  { id: 'g', title: 'Plain', done: false, created: 7 },
]

// today's open tasks first in Today order (overdue, then timed), done excluded, topped up with suggestions
eq('picks order', ids(upNext(tasks, [], TODAY)), { cont: null, picks: ['a', 'b', 'c', 'e'] })
eq('n=2', ids(upNext(tasks, [], TODAY, 2)), { cont: null, picks: ['a', 'b'] })
eq('n=10 dedup', ids(upNext(tasks, [], TODAY, 10)), { cont: null, picks: ['a', 'b', 'c', 'e', 'f', 'g'] })
eq('all done', ids(upNext(tasks.map(t => ({ ...t, done: true })), [], TODAY)), { cont: null, picks: [] })

// continue the last focused task when it's still open, and don't repeat it in picks
const f = (ts, taskId, label = 'x', minutes = 25) => ({ id: String(ts), ts, taskId, label, minutes })
eq('continue last', ids(upNext(tasks, [f(1, 'e'), f(2, 'b')], TODAY)), { cont: 'b', picks: ['a', 'c', 'e', 'f'] })
eq('continue by ts not order', ids(upNext(tasks, [f(5, 'e'), f(2, 'b')], TODAY)), { cont: 'e', picks: ['a', 'b', 'c', 'f'] })
eq('last without task skipped', ids(upNext(tasks, [f(1, 'c'), f(2, null)], TODAY)).cont, 'c')
eq('last task done -> no continue', ids(upNext(tasks, [f(1, 'b'), f(2, 'd')], TODAY)).cont, null)
eq('last task deleted -> no continue', ids(upNext(tasks, [f(1, 'zzz')], TODAY)).cont, null)
eq('no ts uses array order', ids(upNext(tasks, [{ taskId: 'e', minutes: 5 }, { taskId: 'c', minutes: 5 }], TODAY)).cont, 'c')

// stats: grouped by task id, current title wins, so renames don't split stats
const focus = [f(1, 'a', 'Old name', 25), f(2, 'a', 'Late report', 25), f(3, null, 'Deep work', 30), f(4, null, 'Deep work', 10), f(5, 'gone', 'Deleted task', 15)]
eq('rename grouping', focusByTask(focus, tasks), [['Late report', 50], ['Deep work', 40], ['Deleted task', 15]])
eq('label not merged with same-named task', focusByTask([f(1, 'a', 'Late report', 10), f(2, null, 'Late report', 5)], tasks), [['Late report', 10], ['Late report', 5]])
eq('untitled', focusByTask([{ minutes: 3 }], []), [['Untitled', 3]])
eq('top 5', focusByTask([1, 2, 3, 4, 5, 6].map(i => f(i, null, `L${i}`, i)), []).map(x => x[0]), ['L6', 'L5', 'L4', 'L3', 'L2'])

// subtask toggling
const subs = [{ id: 's1', title: 'Outline', done: true }, { id: 's2', title: 'Draft', done: false }]
eq('toggle on', toggleSub(subs, 's2').map(s => s.done), [true, true])
eq('toggle off', toggleSub(subs, 's1').map(s => s.done), [false, false])
eq('toggle immutable', subs[1].done, false)
eq('toggle empty', toggleSub(undefined, 's1'), [])

console.log(`${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
