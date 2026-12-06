import { closeDay, closeSum, closedLine, leftoverWhere, mergeSum, tomorrowPlan } from '../src/shutdown.js'
import { bucketOf, nextDue, planSuggestions, snoozePatch } from '../src/taskDates.js'

const TODAY = '2026-12-06', TMR = '2026-12-07'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const apply = (t, p) => ({ ...t, ...p })
const overdue = { id: 'a', title: 'Late', due: '2026-12-04', done: false, created: 1 }
const dueToday = { id: 'b', title: 'Due today', due: TODAY, time: '15:30', done: false, created: 2 }
const planned = { id: 'c', title: 'Planned', today: TODAY, done: false, created: 3 }
const plannedDueLater = { id: 'd', title: 'Planned, due Friday', today: TODAY, due: '2026-12-11', done: false, created: 4 }
const daily = { id: 'r', title: 'Daily', due: TODAY, repeat: { every: 'day' }, done: false, created: 6 }
const weekly = { id: 'w', title: 'Weekly', due: '2026-12-01', repeat: { every: 'week' }, done: false, created: 7 }
const all = [overdue, dueToday, planned, plannedDueLater, daily, weekly]

// default: everything moves to tomorrow via snoozePatch; repeating tasks skip to their next occurrence
const c0 = closeDay(all, TODAY, {})
eq('default patches', c0.patches.map(p => p.id), ['a', 'b', 'c', 'd', 'r', 'w'])
for (const t of [overdue, dueToday, planned, plannedDueLater])
  eq(`default ${t.id} = snoozePatch`, c0.patches.find(p => p.id === t.id).patch, snoozePatch(t, TODAY))
eq('daily skips to next occurrence', c0.patches.find(p => p.id === 'r').patch, { due: nextDue(daily.repeat, TODAY, TODAY), today: null })
eq('overdue weekly skips past today', c0.patches.find(p => p.id === 'w').patch.due > TODAY, true)
eq('nobody stays on today', all.map(t => bucketOf(apply(t, c0.patches.find(p => p.id === t.id).patch), TODAY)).every(b => b !== 'today'), true)
eq('no drops', c0.drops, [])
eq('counts', c0.counts, { moved: 6, someday: 0, deleted: 0 })

// overrides
const c1 = closeDay(all, TODAY, { a: 'someday', c: 'drop', r: 'someday', w: 'drop' })
eq('someday clears dates', c1.patches.find(p => p.id === 'a').patch, { today: null, due: null, time: null })
eq('someday on repeating = default skip', c1.patches.find(p => p.id === 'r').patch, c0.patches.find(p => p.id === 'r').patch)
eq('drop deletes', c1.drops, ['c'])
eq('drop has no patch', c1.patches.some(p => p.id === 'c'), false)
eq('drop on repeating = default skip (never deletes the series)', c1.patches.find(p => p.id === 'w').patch, c0.patches.find(p => p.id === 'w').patch)
eq('override counts: Someday is not moved to tomorrow', c1.counts, { moved: 4, someday: 1, deleted: 1 })
// the row label follows the branch closeDay takes
const repAhead = { id: 'ra', title: 'Repeat, planned today, due later', today: TODAY, due: '2026-12-09', repeat: { every: 'week' }, done: false, created: 8 }
eq('repeat due later = snooze', closeDay([repAhead], TODAY, {}).patches[0].patch, snoozePatch(repAhead, TODAY))
eq('where: plain', leftoverWhere(planned, TODAY), 'tomorrow')
eq('where: repeat due', leftoverWhere(daily, TODAY), 'next')
eq('where: repeat overdue', leftoverWhere(weekly, TODAY), 'next')
eq('where: repeat due later', leftoverWhere(repAhead, TODAY), 'tomorrow')
eq('unknown override = default', closeDay([planned], TODAY, { c: 'huh' }).patches[0].patch, snoozePatch(planned, TODAY))
eq('no leftovers', closeDay([], TODAY, {}), { patches: [], drops: [], counts: { moved: 0, someday: 0, deleted: 0 } })
eq('done and future tasks are ignored', closeDay([{ ...planned, done: true }, { id: 'f', due: '2026-12-09' }, { id: 'n' }], TODAY, {}).patches, [])

// tomorrowPlan: planSuggestions for tomorrow that are not on it yet; preselects enough to make 3 with what is already there
const onTmr = [{ ...overdue, due: TMR }, { ...planned, today: TMR }]
const rest = [
  { id: 'x', title: 'Do first', urgent: true, important: true, done: false, created: 7 },
  { id: 'y', title: 'Due in 3 days', due: '2026-12-09', done: false, created: 8 },
  { id: 'z', title: 'Done', done: true, created: 9 },
  { id: 'v', title: 'Plain', done: false, created: 10 },
  { id: 'u', title: 'Plain 2', done: false, created: 11 },
]
const tp = tomorrowPlan([...onTmr, ...rest], TODAY)
eq('plan picks skip tasks already on tomorrow', tp.picks.map(t => t.id), planSuggestions(rest, TMR).map(t => t.id))
eq('plan load counts tomorrow', tp.load, 2)
eq('plan preselects to fill 3', tp.preselected, ['x'])
const empty = tomorrowPlan(rest, TODAY)
eq('empty tomorrow preselects top 3', empty.preselected, planSuggestions(rest, TMR).slice(0, 3).map(t => t.id))
eq('full tomorrow preselects none', tomorrowPlan([...onTmr, { ...dueToday, due: TMR }, ...rest], TODAY).preselected, [])
const sent = { ...overdue, due: null, today: null, time: null, urgent: true, important: true } // just sent to Someday
eq('leftovers just sorted are never picked again', tomorrowPlan([sent, ...rest], TODAY, ['a']).picks.some(t => t.id === 'a'), false)
eq('plan undefined', tomorrowPlan(undefined, TODAY), { picks: [], load: 0, preselected: [] })

// running sum for a day closed more than once
eq('merge add', mergeSum({ moved: 3, someday: 0, deleted: 0, planned: 2 }, { moved: 1, someday: 1, deleted: 1, planned: 1 }), { moved: 4, someday: 1, deleted: 1, planned: 3 })
eq('merge from nothing', mergeSum(undefined, { moved: 2 }), { moved: 2, someday: 0, deleted: 0, planned: 0 })
// closing twice on the same day adds that pass's counts to the first sum, never overwrites it
const first = closeSum({}, TODAY, { moved: 3, deleted: 1, planned: 3 })
eq('first close sets today', first, { taskShutdown: TODAY, taskShutdownSum: { moved: 3, someday: 0, deleted: 1, planned: 3 } })
const second = closeSum(first, TODAY, { moved: 2, planned: 1 })
eq('second close same day adds the moved count', second.taskShutdownSum.moved, 5)
eq('second close same day adds', second.taskShutdownSum, { moved: 5, someday: 0, deleted: 1, planned: 4 })
eq('second close with nothing keeps the sum', closeSum(second, TODAY, { moved: 0 }).taskShutdownSum, second.taskShutdownSum)
eq('new day starts fresh', closeSum(first, TMR, { moved: 1 }).taskShutdownSum, { moved: 1, someday: 0, deleted: 0, planned: 0 })

// the closed line on Today
eq('closedLine moved', closedLine({ moved: 2, someday: 0, deleted: 0, planned: 3 }), 'Day closed · 2 moved to tomorrow')
eq('closedLine one moved', closedLine({ moved: 1 }), 'Day closed · 1 moved to tomorrow')
eq('closedLine someday', closedLine({ moved: 1, someday: 2 }), 'Day closed · 1 moved to tomorrow · 2 to Someday')
eq('closedLine nothing moved', closedLine({ moved: 0, deleted: 1 }), 'Day closed')
eq('closedLine no sum', closedLine(undefined), 'Day closed')
eq('closedLine after two closes', closedLine(second.taskShutdownSum), 'Day closed · 5 moved to tomorrow')

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
