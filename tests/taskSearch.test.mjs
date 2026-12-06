import { matchTask, searchTasks, logbook, logbookSize, logDay, norm } from '../src/taskSearch.js'
import { rollForward } from '../src/taskDates.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ts = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime() // December 2026, local time
const TODAY = '2026-12-06'

const cafe = { id: 'a', title: 'Café with Zoë', notes: 'bring the Résumé', tags: ['social'], done: false, created: 1 }
const report = { id: 'b', title: 'Quarterly report', tags: ['work'], important: true, done: false, created: 2, subtasks: [{ id: 's', title: 'Collect numbers', done: false }] }
const tax = { id: 'c', title: 'File taxes', urgent: true, important: true, done: false, created: 3 }
const oldDone = { id: 'd', title: 'Report draft', done: true, doneAt: ts(1, 9), created: 4 }
const newDone = { id: 'e', title: 'Report review', done: true, doneAt: ts(5, 9), created: 5 }
const tasks = [cafe, report, tax, oldDone, newDone]
const ids = r => r.map(t => t.id)

// norm
eq('norm accents', norm('Ça Été ÑANDÚ'), 'ca ete nandu')
eq('norm nullish', norm(undefined), '')
// empty query
eq('blank match', matchTask(cafe, ''), false)
eq('space match', matchTask(cafe, '   '), false)
eq('blank search', searchTasks(tasks, ''), [])
eq('hash-only search', searchTasks(tasks, '#'), [])
// title, case and accents both ways
eq('accent-insensitive', matchTask(cafe, 'cafe'), true)
eq('accent in query', matchTask(cafe, 'ZOË'), true)
eq('plain query, accented title', matchTask(cafe, 'zoe'), true)
eq('notes', matchTask(cafe, 'resume'), true)
eq('miss', matchTask(cafe, 'milk'), false)
// tags with or without '#'
eq('tag plain', matchTask(report, 'work'), true)
eq('tag hash', matchTask(report, '#work'), true)
eq('tag hash miss', matchTask(cafe, '#work'), false)
eq('tag search', ids(searchTasks(tasks, '#social')), ['a'])
// subtasks
eq('subtask', matchTask(report, 'numbers'), true)
eq('subtask partial', matchTask(report, 'collect'), true)
// multi-word AND
eq('and both', matchTask(report, 'quarterly numbers'), true)
eq('and one missing', matchTask(report, 'quarterly milk'), false)
eq('and order free', matchTask(cafe, 'zoe cafe'), true)
eq('and with tag', matchTask(report, '#work report'), true)
// ordering: open by priority, then done newest first
eq('order', ids(searchTasks(tasks, 'report')), ['b', 'e', 'd'])
eq('priority', ids(searchTasks([cafe, report, tax], 'e')), ['c', 'b', 'a'])
eq('task without fields', matchTask({ id: 'x', title: 'Bare' }, 'bare'), true)

// logbook: day grouping across midnight
const late = { id: 'l', title: 'Late night', done: true, doneAt: ts(5, 23, 59) }
const early = { id: 'm', title: 'Early morning', done: true, doneAt: ts(6, 0, 1) }
const morning = { id: 'n', title: 'Morning', done: true, doneAt: ts(6, 9) }
const open = { id: 'o', title: 'Not done', done: false }
const lb = logbook([late, open, early, morning], TODAY)
eq('groups', lb.map(([k, es]) => [k, es.map(e => e.t.id)]), [['2026-12-06', ['n', 'm']], ['2026-12-05', ['l']]])
eq('live entries not past', lb.flatMap(([, es]) => es.map(e => e.past)), [false, false, false])
eq('empty logbook', logbook([open], TODAY), [])
eq('limit', logbook([late, early, morning], TODAY, 2).map(([k, es]) => [k, es.length]), [['2026-12-06', 2]])
eq('future clamps to today', logbook([{ id: 'f', title: 'F', done: true, doneAt: ts(8, 9) }], TODAY).map(([k]) => k), ['2026-12-06'])

// repeating: completions[] appear as past rows, the live task isn't duplicated
let gym = { id: 'g', title: 'Gym', repeat: { every: 'day' }, due: '2026-12-04', done: false, created: 1 }
gym = rollForward(gym, ts(4, 7))
gym = rollForward(gym, ts(5, 7))
const lbg = logbook([gym, morning], TODAY)
eq('repeat days', lbg.map(([k, es]) => [k, es.map(e => `${e.t.id}:${e.past}`)]), [['2026-12-06', ['n:false']], ['2026-12-05', ['g:true']], ['2026-12-04', ['g:true']]])
eq('repeat open size', logbookSize([gym, morning]), 3)
// a repeating task later completed for good: doneAt is the live row, also-listed doneAt not doubled
const gymDone = { ...gym, done: true, doneAt: ts(6, 8), completions: [...gym.completions, ts(6, 8)] }
const lbd = logbook([gymDone], TODAY)
eq('no double count', lbd.map(([k, es]) => [k, es.map(e => e.past)]), [['2026-12-06', [false]], ['2026-12-05', [true]], ['2026-12-04', [true]]])
eq('size no double', logbookSize([gymDone]), 3)

// `before`: only completions from before that day (Tasks keeps today's done rows inline)
eq('before today: one completion today, nothing older', logbookSize([morning, open], TODAY), 0)
eq('before today: logbook empty', logbook([morning, open], TODAY, Infinity, TODAY), [])
eq('before today: size counts older only', logbookSize([late, early, morning], TODAY), 1)
eq('before today: groups older only', logbook([late, early, morning], TODAY, Infinity, TODAY).map(([k, es]) => [k, es.map(e => e.t.id)]), [['2026-12-05', ['l']]])
eq('before today: repeat completions today left out', logbookSize([gymDone], TODAY), 2)
eq('before today: future timestamps left out', logbookSize([{ id: 'f', done: true, doneAt: ts(8, 9) }], TODAY), 0)

// day labels
eq('label today', logDay(TODAY, TODAY), 'Today')
eq('label yesterday', logDay('2026-12-05', TODAY), 'Yesterday')
eq('label weekday', logDay('2026-12-04', TODAY).includes('·'), true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
