import { agendaFor, nextUp, freeSlots, unscheduled, timedToday, taskMinutes, schedulePatch, relLabel, fmtMins, afterThat, clashWith } from '../src/agenda.js'

const TODAY = '2026-12-06', Y = '2026-12-05', TMR = '2026-12-07'
const at = (hm, k = TODAY) => { const [y, m, d] = k.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime() }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const brief = items => items.map(i => `${i.kind}:${i.id}`)

// ---- which tasks are timed today / unscheduled ----
const tasks = [
  { id: 'call', title: 'Call mom', due: TODAY, time: '15:30', done: false },
  { id: 'gym', title: 'Gym', due: TODAY, time: '07:00', est: 2, done: false },
  { id: 'late', title: 'Overdue timed', due: Y, time: '09:00', done: false },
  { id: 'plan', title: 'Planned timed', today: TODAY, due: TMR, time: '11:00', done: false },
  { id: 'untimed', title: 'Planned untimed', today: TODAY, done: false },
  { id: 'dueToday', title: 'Due today untimed', due: TODAY, done: false },
  { id: 'done', title: 'Done timed', due: TODAY, time: '10:00', done: true },
  { id: 'tmr', title: 'Tomorrow', due: TMR, time: '10:00', done: false },
  { id: 'any', title: 'Anytime', done: false },
  { id: 'badtime', title: 'Weird time', due: TODAY, time: 'soon', done: false },
]
eq('timedToday', tasks.filter(t => timedToday(t, TODAY)).map(t => t.id), ['call', 'gym', 'plan'])
eq('unscheduled: untimed today + overdue timed + junk time', unscheduled(tasks, TODAY).map(t => t.id), ['late', 'untimed', 'dueToday', 'badtime'])
eq('unscheduled empty', unscheduled([], TODAY), [])
eq('unscheduled undefined', unscheduled(undefined, TODAY), [])

// ---- durations ----
eq('dur default', taskMinutes({}, 25), 25)
eq('dur est', taskMinutes({ est: 3 }, 25), 75)
eq('dur min 15', taskMinutes({ est: 1 }, 10), 15)
eq('dur bad focusLen', taskMinutes({}, undefined), 25)

// ---- agendaFor: ordering, merging, clipping ----
const focus = [
  { id: 'a', ts: at('09:25'), minutes: 25, label: 'Write report' },
  { id: 'old', ts: at('10:00', Y), minutes: 25, label: 'Yesterday' },
  { id: 'midnight', ts: at('00:10'), minutes: 30, label: 'Late night' }, // started yesterday 23:40
  { id: 'nots', minutes: 25, label: 'No timestamp' },
  { id: 'zero', ts: at('12:00'), minutes: 0, label: 'Zero' },
  { id: 'nolabel', ts: at('12:00'), minutes: 20 },
]
const sessions = [{ id: 'm', ts: at('08:10'), minutes: 10, title: 'Breath basics' }, { id: 'old', ts: at('08:10', Y), minutes: 10, title: 'Old' }]
const NOW = at('12:30')
const items = agendaFor({ tasks, focus, sessions, today: TODAY, focusLen: 25, now: NOW })
eq('agenda order', brief(items), ['focus:f-midnight', 'task:gym', 'meditate:s-m', 'focus:f-a', 'task:plan', 'focus:f-nolabel', 'task:call'])
const by = id => items.find(i => i.id === id)
eq('clipped to start of today', [by('f-midnight').start, by('f-midnight').end], [at('00:00'), at('00:10')])
eq('focus start = ts - minutes', [by('f-a').start, by('f-a').end], [at('09:00'), at('09:25')])
eq('task range uses est × focusLen', [by('gym').start, by('gym').end], [at('07:00'), at('07:50')])
eq('focus without label', by('f-nolabel').title, 'Focus round')
eq('task carries its task', by('call').task.id, 'call')
eq('past flags', items.map(i => i.past), [true, true, true, true, true, true, false])
eq('agenda empty', agendaFor({ today: TODAY, now: NOW }), [])
eq('agenda undefined', agendaFor(), [])
// a late task is clipped at midnight
const late = agendaFor({ tasks: [{ id: 'x', title: 'Late', due: TODAY, time: '23:50', est: 2, done: false }], today: TODAY, now: NOW })
eq('clip to end of today', late[0].end, at('00:00', TMR))
// in-progress task is not past
eq('in progress not past', agendaFor({ tasks, today: TODAY, now: at('15:40') }).find(i => i.id === 'call').past, false)

// ---- nextUp ----
eq('nextUp upcoming', (({ item, state, mins }) => [item.id, state, mins])(nextUp(items, at('15:05'))), ['call', 'soon', 25])
eq('nextUp rounds up seconds', nextUp(items, at('15:05') + 20000).mins, 25)
eq('nextUp in progress', (({ item, state, mins }) => [item.id, state, mins])(nextUp(items, at('15:40'))), ['call', 'now', 10])
eq('nextUp at start', (({ state, mins }) => [state, mins])(nextUp(items, at('15:30'))), ['now', 0])
eq('nextUp none after last', nextUp(items, at('16:00')), null)
eq('nextUp none for empty', nextUp([], NOW), null)
eq('nextUp ignores focus', nextUp([{ kind: 'focus', id: 'f', start: at('13:00'), end: at('13:25') }], NOW), null)
eq('afterThat', afterThat(items, by('plan'))?.id, 'call')
eq('afterThat none', afterThat(items, by('call')), null)

// ---- labels ----
eq('rel soon', relLabel({ state: 'soon', mins: 25 }), 'in 25 min')
eq('rel soon hours', relLabel({ state: 'soon', mins: 125 }), 'in 2 h 5 min')
eq('rel now', relLabel({ state: 'now', mins: 0 }), 'now')
eq('rel started', relLabel({ state: 'now', mins: 10 }), 'started 10 min ago')
eq('rel null', relLabel(null), '')
eq('fmtMins hour', fmtMins(60), '1 h')

// ---- freeSlots ----
const busy = agendaFor({ tasks: [
  { id: 'b1', title: 'B1', due: TODAY, time: '13:00', done: false }, // 13:00–13:25
  { id: 'b2', title: 'B2', due: TODAY, time: '14:00', est: 2, done: false }, // 14:00–14:50
], today: TODAY, focusLen: 25, now: at('12:10') })
eq('rounds up to next half hour', freeSlots([], at('12:10'), { durMin: 25 }), ['12:30', '13:00', '13:30'])
eq('strictly after now on the half hour', freeSlots([], at('12:30'), { durMin: 25, count: 1 }), ['13:00'])
eq('skips busy ranges', freeSlots(busy, at('12:10'), { durMin: 25 }), ['12:30', '13:30', '15:00'])
eq('long task skips gaps that are too short', freeSlots(busy, at('12:10'), { durMin: 50, count: 2 }), ['15:00', '16:00'])
eq('ignores focus/meditation', freeSlots([{ kind: 'focus', start: at('12:30'), end: at('13:30') }], at('12:10'), { durMin: 25, count: 1 }), ['12:30'])
eq('end-of-day cutoff', freeSlots([], at('20:40'), { durMin: 50 }), ['21:00'])
eq('custom endHour', freeSlots([], at('20:40'), { durMin: 25, endHour: 23 }), ['21:00', '21:30', '22:00'])
eq('late at night', freeSlots([], at('21:50'), { durMin: 25 }), [])
eq('after midnight cutoff', freeSlots([], at('23:30'), { durMin: 15 }), [])
eq('count', freeSlots([], at('08:00'), { durMin: 25, count: 5 }).length, 5)
eq('fully booked', freeSlots(agendaFor({ tasks: [{ id: 'x', title: 'X', due: TODAY, time: '18:00', est: 10, done: false }], today: TODAY, now: at('17:50') }), at('17:50'), { durMin: 25 }), [])

// ---- clash + schedule patch ----
eq('clash', clashWith(busy, TODAY, '13:15', 25)?.id, 'b1')
eq('no clash', clashWith(busy, TODAY, '13:30', 25), null)
eq('clash bad input', clashWith(busy, TODAY, '', 25), null)
eq('patch undated -> due today', schedulePatch({ id: 'x' }, '15:00', TODAY), { time: '15:00', due: TODAY })
eq('patch overdue one-off keeps due, planned today', schedulePatch({ id: 'x', due: Y }, '15:00', TODAY), { time: '15:00', today: TODAY })
eq('patch due today keeps due', schedulePatch({ id: 'x', due: TODAY }, '15:00', TODAY), { time: '15:00' })
eq('patch future due keeps due, planned today', schedulePatch({ id: 'x', due: TMR, today: TODAY }, '15:00', TODAY), { time: '15:00', today: TODAY })
eq('patch overdue repeating keeps the series', schedulePatch({ id: 'x', due: Y, repeat: 'daily' }, '15:00', TODAY), { time: '15:00', today: TODAY })
eq('patch repeating due today', schedulePatch({ id: 'x', due: TODAY, repeat: 'daily' }, '15:00', TODAY), { time: '15:00' })
eq('overdue repeating with today+time is timed today', timedToday({ id: 'x', due: Y, repeat: 'daily', today: TODAY, time: '15:00' }, TODAY), true)
eq('overdue one-off with today+time is timed today', timedToday({ id: 'x', due: Y, today: TODAY, time: '15:00' }, TODAY), true)
eq('overdue one-off with time but no plan is not timed today', timedToday({ id: 'x', due: Y, time: '15:00' }, TODAY), false)
const od = agendaFor({ tasks: [{ id: 'o', title: 'O', due: Y, today: TODAY, time: '15:00', done: false }, { id: 'r', title: 'R', due: Y, repeat: 'daily', today: TODAY, time: '16:00', done: false }, { id: 'n', title: 'N', due: TODAY, time: '17:00', done: false }], today: TODAY, now: NOW })
eq('overdue flag on overdue tasks only', od.map(i => i.overdue), [true, true, false])
eq('overdue items keep their due date', od.map(i => i.task.due), [Y, Y, TODAY])
eq('due later with today+time is timed today', timedToday({ id: 'x', due: TMR, today: TODAY, time: '15:00' }, TODAY), true)
// scheduled tasks become timed today (so they leave the unscheduled list and join the clock)
for (const t of unscheduled(tasks, TODAY)) eq(`schedule ${t.id} -> timed`, timedToday({ ...t, ...schedulePatch(t, '16:00', TODAY) }, TODAY), true)

console.log(`${fail ? 'FAILED ' + fail + ', ' : ''}${pass} passed`)
if (fail) process.exit(1)
