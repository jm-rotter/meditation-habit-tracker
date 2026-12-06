import { closedLine, countsText, decisionPatch, isMove, mergeCounts, planShutdown, shutdownCounts, tomorrowPicks } from '../src/shutdown.js'
import { bucketOf, planSuggestions, snoozePatch } from '../src/taskDates.js'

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
const plannedOverdue = { id: 'e', title: 'Planned + overdue', today: '2026-12-05', due: '2026-12-05', done: false, created: 5 }
const daily = { id: 'r', title: 'Daily', due: TODAY, repeat: { every: 'day' }, done: false, created: 6 }

// tomorrow = exactly snoozePatch
for (const t of [overdue, dueToday, planned, plannedDueLater, plannedOverdue, daily])
  eq(`tomorrow ${t.id}`, decisionPatch(t, { kind: 'tomorrow' }, TODAY), snoozePatch(t, TODAY))
eq('tomorrow lands on tomorrow', [overdue, dueToday, planned, plannedDueLater].map(t => bucketOf(apply(t, decisionPatch(t, { kind: 'tomorrow' }, TODAY)), TMR)), ['today', 'today', 'today', 'today'])
eq('tomorrow leaves today', [overdue, dueToday, planned, plannedDueLater].map(t => bucketOf(apply(t, decisionPatch(t, { kind: 'tomorrow' }, TODAY)), TODAY)), ['upcoming', 'upcoming', 'upcoming', 'upcoming'])

// a picked day: plan moves; a due date moves only when it is today or overdue
const DAY = '2026-12-10'
eq('day overdue', decisionPatch(overdue, { kind: 'day', day: DAY }, TODAY), { today: DAY, due: DAY })
eq('day due today', decisionPatch(dueToday, { kind: 'day', day: DAY }, TODAY), { today: DAY, due: DAY })
eq('day planned', decisionPatch(planned, { kind: 'day', day: DAY }, TODAY), { today: DAY })
eq('day keeps future due', decisionPatch(plannedDueLater, { kind: 'day', day: DAY }, TODAY), { today: DAY })
eq('day repeating ok', decisionPatch(daily, { kind: 'day', day: DAY }, TODAY), { today: DAY, due: DAY })
eq('day after future due', decisionPatch(plannedDueLater, { kind: 'day', day: '2026-12-20' }, TODAY), { today: '2026-12-20' })
eq('day today refused', decisionPatch(planned, { kind: 'day', day: TODAY }, TODAY), null)
eq('day past refused', decisionPatch(planned, { kind: 'day', day: '2026-12-01' }, TODAY), null)
eq('day missing refused', decisionPatch(planned, { kind: 'day' }, TODAY), null)
eq('day garbage refused', decisionPatch(planned, { kind: 'day', day: 'soon' }, TODAY), null)
eq('day lands on that day', bucketOf(apply(overdue, decisionPatch(overdue, { kind: 'day', day: DAY }, TODAY)), DAY), 'today')
eq('day not before', bucketOf(apply(overdue, decisionPatch(overdue, { kind: 'day', day: DAY }, TODAY)), '2026-12-09'), 'upcoming')

// someday clears plan, due and time; never for repeating tasks
eq('someday', decisionPatch(dueToday, { kind: 'someday' }, TODAY), { today: null, due: null, time: null })
eq('someday -> anytime', bucketOf(apply(plannedOverdue, decisionPatch(plannedOverdue, { kind: 'someday' }, TODAY)), TODAY), 'anytime')
eq('someday repeating refused', decisionPatch(daily, { kind: 'someday' }, TODAY), null)
eq('someday weekly refused', decisionPatch({ ...planned, repeat: { every: 'week', days: [1] } }, { kind: 'someday' }, TODAY), null)

// done / delete are handed back to the caller; unknown or missing decisions do nothing
eq('done', decisionPatch(overdue, { kind: 'done' }, TODAY), 'done')
eq('delete', decisionPatch(daily, { kind: 'delete' }, TODAY), 'delete')
eq('none', decisionPatch(overdue, undefined, TODAY), null)
eq('unknown', decisionPatch(overdue, { kind: 'later' }, TODAY), null)
eq('no task', decisionPatch(null, { kind: 'done' }, TODAY), null)
eq('isMove', [{ kind: 'tomorrow' }, { kind: 'day' }, { kind: 'someday' }, { kind: 'done' }, { kind: 'delete' }, null].map(isMove), [true, true, true, false, false, false])

// planShutdown: undecided and refused rows are left alone; counts
const list = [overdue, dueToday, planned, daily, plannedOverdue]
const plan = planShutdown(list, { a: { kind: 'tomorrow' }, b: { kind: 'done' }, r: { kind: 'someday' }, e: { kind: 'delete' } }, TODAY)
eq('plan ids', plan.map(([t]) => t.id), ['a', 'b', 'e'])
eq('plan patches', plan.map(([, , p]) => p), [{ due: TMR }, 'done', 'delete'])
eq('counts', shutdownCounts(plan), { moved: 1, done: 1, deleted: 1 })
eq('empty plan', planShutdown(list, {}, TODAY), [])
eq('empty counts', shutdownCounts([]), { moved: 0, done: 0, deleted: 0 })

// tomorrowPicks: moved first (in given order), then tomorrow's suggestions, no repeats, open only
const after = [
  { ...overdue, due: TMR },                         // moved (due moved)
  { ...planned, today: TMR },                       // moved (plan moved; planSuggestions skips it)
  { id: 'x', title: 'Do first', urgent: true, important: true, done: false, created: 7 },
  { id: 'y', title: 'Due in 3 days', due: '2026-12-09', done: false, created: 8 },
  { id: 'z', title: 'Done', done: true, created: 9 },
  { id: 'w', title: 'Plain', done: false, created: 10 },
]
const sugIds = planSuggestions(after, TMR).map(t => t.id)
eq('suggestions for tomorrow', sugIds, ['a', 'x', 'y', 'w'])
eq('picks order', tomorrowPicks(after, TODAY, ['c', 'a']).map(t => t.id), ['c', 'a', 'x', 'y', 'w'])
eq('picks no moved', tomorrowPicks(after, TODAY, []).map(t => t.id), sugIds)
eq('picks skip done/missing moved', tomorrowPicks(after, TODAY, ['z', 'gone', 'w']).map(t => t.id), ['w', 'a', 'x', 'y'])
eq('picks empty', tomorrowPicks([], TODAY, []), [])
eq('picks undefined', tomorrowPicks(undefined, TODAY), [])

// running sum for a day closed more than once
eq('merge add', mergeCounts({ moved: 3, done: 1, deleted: 0, planned: 2 }, { moved: 1, done: 0, deleted: 1, planned: 1 }), { moved: 4, done: 1, deleted: 1, planned: 3 })
eq('merge from nothing', mergeCounts(undefined, { moved: 2 }), { moved: 2, done: 0, deleted: 0, planned: 0 })
eq('merge take away', mergeCounts({ moved: 4, done: 1, deleted: 1, planned: 3 }, { moved: 1, deleted: 1 }, -1), { moved: 3, done: 1, deleted: 0, planned: 3 })
eq('merge never below 0', mergeCounts({ moved: 1 }, { moved: 3, done: 2 }, -1), { moved: 0, done: 0, deleted: 0, planned: 0 })

// summary lines
eq('countsText', countsText({ moved: 2, done: 1, deleted: 0 }), '2 moved · 1 done')
eq('countsText empty', countsText({}), '')
eq('closedLine all', closedLine(3, 2, 3), 'You finished 3, moved 2 and planned 3 for tomorrow. Rest well.')
eq('closedLine two', closedLine(0, 2, 1), 'You moved 2 and planned 1 for tomorrow. Rest well.')
eq('closedLine one', closedLine(4, 0, 0), 'You finished 4. Rest well.')
eq('closedLine none', closedLine(0, 0, 0), 'Rest well. Tomorrow is a fresh page.')

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
