import { defaultDur, placeDay, planPatches, scheduleAllItems, nudgeItems, tidyPrompt, mergeTidy } from '../src/dumpPlan.js'
import { parseDayPlan } from '../src/dayPlanParse.js'
import { taskMinutes } from '../src/agenda.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const DAY = '2026-12-06' // Sunday
const at = (h, m = 0) => new Date(2026, 11, 6, h, m)
const plan = (text, { now = at(6), tasks = [], ...o } = {}) => {
  const items = parseDayPlan(text, { tasks, now })
  return { items, ...placeDay(items, { tasks, day: DAY, now, ...o }) }
}
const times = r => r.blocks.map(b => [b.title, b.at, b.dur])

// default lengths by kind of thing
for (const [title, want] of [['Call mum', 15], ['Email Sam', 15], ['Gym', 60], ['Groceries', 45], ['Read', 30], ['Write report', 30]])
  eq('default ' + title, defaultDur({ title }), want)
eq('own length wins', defaultDur({ title: 'Gym', dur: 20 }), 20)
eq('matched task uses its estimate', defaultDur({ title: 'x', taskId: 'r' }, [{ id: 'r', est: 2 }], 25), 50)
eq('taskMinutes honours mins', taskMinutes({ mins: 40 }), 40)
eq('taskMinutes est beats mins', taskMinutes({ mins: 40, est: 2 }, 25), 50)

// the example day
let r = plan('gym at 7, 2h on the report this morning, call mum after lunch, groceries, read before bed')
eq('example day', times(r), [['Gym', '07:00', 60], ['Work on the report', '08:00', 120], ['Call mum', '13:00', 15], ['Groceries', '13:15', 45], ['Read', '21:00', 30]])
eq('example has nothing left over', [r.unplaced.length, r.later.length], [0, 0])
eq('blocks sorted by start', r.blocks.map(b => b.start).every((s, i, a) => !i || a[i - 1] <= s), true)

// untimed things start after now, on a quarter hour
eq('starts after now on :15', times(plan('write essay', { now: at(9, 5) })), [['Write essay', '09:15', 30]])
eq('not before the day starts', plan('write essay', { now: at(5) }).blocks[0].at, '07:00')

// typed order: an unhinted thing comes after the thing before it
r = plan('report 1h, emails 30 min, walk', { now: at(8) })
eq('typed order', times(r), [['Report', '08:00', 60], ['Emails', '09:00', 30], ['Walk', '09:30', 30]])

// clash: an existing 10:00-11:00 meeting
const meeting = [{ id: 'm', title: 'Meeting', due: DAY, time: '10:00', mins: 60, done: false }]
r = plan('write 30 min, plan week 30 min', { now: at(9, 45), tasks: meeting })
eq('flexible skips the 10-11 meeting', times(r), [['Write', '11:00', 30], ['Plan week', '11:30', 30]])
r = plan('report 2h this morning', { now: at(9), tasks: meeting })
eq('morning block avoids 10-11', times(r), [['Report', '11:00', 120]])
r = plan('call Sam at 10:30', { now: at(8), tasks: meeting })
eq('a fixed time is kept and flagged', [r.blocks[0].at, r.blocks[0].clash], ['10:30', 'Meeting'])
r = plan('standup at 9 for 30 min, deep work 1h', { now: at(8, 30) })
eq('flexible never overlaps a fixed item', times(r), [['Standup', '09:00', 30], ['Deep work', '09:30', 60]])
r = plan('deep work 1h, standup at 9 for 30 min', { now: at(8, 30) })
eq('fixed placed first even if typed later', times(r), [['Standup', '09:00', 30], ['Deep work', '09:30', 60]])
const noOverlap = bs => bs.every((a, i) => bs.every((b, j) => i === j || a.end <= b.start || b.end <= a.start || (a.fixed && b.fixed)))
eq('no overlaps in a busy plan', noOverlap(plan('a 1h, b 45 min, c at 10, d this morning, e after lunch, f, g before bed', { now: at(8), tasks: meeting }).blocks), true)

// focus and meditation sessions are busy too
const focus = [{ id: 'f', ts: at(9).getTime(), minutes: 60, label: 'Focus' }]
r = placeDay(parseDayPlan('write 30 min', { now: at(7, 50) }), { day: DAY, now: at(7, 50), focus })
eq('focus session is busy', r.blocks[0].at, '09:00')

// parts of the day
eq('afternoon', plan('groceries in the afternoon').blocks[0].at, '13:00')
eq('evening', plan('laundry tonight').blocks[0].at, '17:00')
eq('first thing', plan('meditate 10m first thing', { now: at(5) }).blocks[0].at, '07:00')
eq('part already over falls back to now', plan('report this morning', { now: at(14) }).blocks[0].at, '14:00')

// what doesn't go on today's clock
r = plan('essay 3h', { now: at(21, 50) })
eq('no room left -> unplaced', [r.blocks.length, r.unplaced.map(i => i.title)], [0, ['Essay']])
r = plan('dentist friday 3pm, gym')
eq('another day -> later', [r.later.map(i => i.title), r.blocks.map(b => b.title)], [['Dentist'], ['Gym']])

// existing tasks: re-timed, not duplicated, their old slot is free
const tasks = [{ id: 'r', title: 'Write quarterly report', due: DAY, time: '10:00', est: 2, done: false }, { id: 'g', title: 'Groceries', done: false }]
r = plan('report at 10:30, groceries', { now: at(9), tasks })
eq('matched keeps its id', r.blocks.map(b => b.taskId ?? null), ['r', 'g'])
eq('own old slot is not a clash', r.blocks[0].clash ?? null, null)
eq('matched length from estimate', r.blocks[0].dur, 50)

// patches
r = plan('gym at 7 #health, report at 14:00 for 1h, groceries, dentist friday 3pm', { now: at(6), tasks })
const p = planPatches(r, tasks, DAY)
eq('new tasks added with day, time and length', p.add.map(t => [t.title, t.due, t.time, t.mins]), [['Gym', DAY, '07:00', 60], ['Dentist', '2026-12-11', '15:00', null]])
eq('new keep tags', p.add[0].tags, ['health'])
eq('existing get a time (and own length)', p.update, [{ id: 'r', patch: { time: '14:00', mins: 60, est: null } }, { id: 'g', patch: { time: '15:00', due: DAY } }])
eq('unplaced new still added for the day', planPatches(plan('essay 3h', { now: at(21, 50) }), [], DAY).add.map(t => [t.title, t.due, t.time]), [['Essay', DAY, null]])

// tomorrow: the whole day is free from the start hour
r = placeDay(parseDayPlan('gym, report 1h', { now: at(20) }), { day: '2026-12-07', now: at(20) })
eq('tomorrow from 7:00', times(r), [['Gym', '07:00', 60], ['Report', '08:00', 60]])

// schedule all: every untimed task for today, no typing
const open = [
  { id: 'a', title: 'Taxes', due: DAY, important: true, done: false },
  { id: 'b', title: 'Plan trip', today: DAY, done: false },
  { id: 'c', title: 'Timed', due: DAY, time: '12:00', done: false },
  { id: 'd', title: 'Later', due: '2026-12-09', done: false },
  { id: 'e', title: 'Done', due: DAY, done: true },
]
const all = scheduleAllItems(open, DAY)
eq('schedule all picks untimed today', all.map(i => i.taskId).sort(), ['a', 'b'])
r = placeDay(all, { tasks: open, day: DAY, now: at(11) })
eq('schedule all places both', r.blocks.length, 2)
eq('schedule all avoids timed task', r.blocks.every(b => b.end <= at(12).getTime() || b.start >= at(12, 25).getTime()), true)

// nudge
r = plan('gym at 7, read', { now: at(6) })
const items = nudgeItems(r.items, r.blocks, 'p1', 15)
eq('nudge sets a time', items[1].at, '08:15')
eq('nudge back', nudgeItems(items, placeDay(items, { day: DAY, now: at(6) }).blocks, 'p1', -30)[1].at, '07:45')
eq('nudge stays in the day', nudgeItems(r.items, r.blocks, 'p0', -24 * 60)[0].at, '00:00')

// AI tidy may only re-time known blocks
r = plan('gym, report 1h, read', { now: at(6) })
eq('prompt lists keys and times', /p0 07:00 Gym/.test(tidyPrompt(r.blocks).prompt), true)
eq('valid tidy', mergeTidy(r.blocks, 'ok [{"key":"p1","at":"07:00"},{"key":"p0","at":"18:00"}]'), { p1: '07:00', p0: '18:00' })
eq('unknown keys ignored', mergeTidy(r.blocks, '[{"key":"zz","at":"09:00","title":"New thing"},{"key":"p2","at":"20:00"}]'), { p2: '20:00' })
eq('overlap rejected', mergeTidy(r.blocks, '[{"key":"p1","at":"09:00"},{"key":"p2","at":"09:15"}]'), null)
eq('overlap with an untouched block rejected', mergeTidy(r.blocks, '[{"key":"p2","at":"07:30"}]'), null)
for (const bad of ['', 'nope', '[{', '[{"key":"p1","at":"25:00"}]', '[{"key":"p1","at":"7"}]', '{"key":"p1"}'])
  eq('malformed ' + JSON.stringify(bad), mergeTidy(r.blocks, bad), null)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
