import { agendaFor, nextUp, freeSlots, unscheduled, timedToday, taskMinutes, schedulePatch, fmtMins, clashWith, isBusy, setTaskHistory } from '../src/agenda.js'
import { autoPlan } from '../src/autoPlan.js'

const TODAY = '2026-12-06', Y = '2026-12-05', TMR = '2026-12-07'
const at = (hm, k = TODAY) => { const [y, m, d] = k.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime() }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; 
// ---- learned lengths (setTaskHistory): est/mins first, then learned, then one round ----
{
  const T = id => new Date(2026, 11, 1, 9).getTime() + id.length
  const learnFrom = ['a', 'b', 'c'].map(id => ({ id, title: `Draft ${id}`, tags: ['writing'], done: true, doneAt: T(id) }))
  const lf = [{ taskId: 'a', minutes: 50 }, { taskId: 'b', minutes: 60 }, { taskId: 'c', minutes: 70 }].map((x, i) => ({ ...x, id: `f${i}`, ts: T(x.taskId) }))
  const essay = { id: 'essay', title: 'Essay', tags: ['writing'], due: TODAY, time: '09:00', done: false }
  setTaskHistory({ focus: lf, tasks: [...learnFrom, essay] })
  eq('learned when no est/mins', taskMinutes(essay, 25), 60)
  eq('est beats learned', taskMinutes({ ...essay, est: 1 }, 25), 25)
  eq('mins beats learned', taskMinutes({ ...essay, mins: 40 }, 25), 40)
  eq('unknown task: one round', taskMinutes({ id: 'zzz' }, 25), 25)
  eq('agenda uses learned length', agendaFor({ tasks: [essay], today: TODAY, now: at('08:00') }).map(i => (i.end - i.start) / 60000), [60])
  setTaskHistory()
  eq('reset: one round again', taskMinutes(essay, 25), 25)
  // an empty focus log changes nothing
  const plain = agendaFor({ tasks, today: TODAY, now: at('08:00') })
  setTaskHistory({ focus: [], tasks })
  eq('empty focus log: same agenda', agendaFor({ tasks, today: TODAY, now: at('08:00') }), plain)
  setTaskHistory()
}
console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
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

// ---- labels ----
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
eq('dayStart: no slot before the day starts', freeSlots([], at('00:09'), { durMin: 25, count: 2, dayStart: 420 }), ['07:00', '07:30'])
eq('dayStart earlier than now changes nothing', freeSlots([], at('12:10'), { durMin: 25, count: 1, dayStart: 420 }), ['12:30'])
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

// ---- calendar events (toAgendaItems output) ----
const EV = { kind: 'event', id: 'e-1', title: 'Meeting', start: at('10:00'), end: at('11:00'), allDay: false, color: '#3366cc' }
const HOL = { kind: 'event', id: 'e-2', title: 'Holiday', start: at('00:00'), end: at('00:00', TMR), allDay: true }
const withEv = agendaFor({ tasks: [{ id: 'a', title: 'A', due: TODAY, time: '09:00', done: false }, { id: 'c', title: 'C', due: TODAY, time: '11:30', done: false }], events: [EV, HOL], today: TODAY, now: at('08:00') })
eq('events merged and sorted, all-day first', brief(withEv), ['event:e-2', 'task:a', 'event:e-1', 'task:c'])
eq('event fields kept', [withEv[2].allDay, withEv[2].color, withEv[2].past, withEv[0].allDay], [false, '#3366cc', false, true])
eq('agendaFor ignores non-events in events', agendaFor({ events: [{ kind: 'task', id: 'x', start: at('10:00'), end: at('11:00') }, null], today: TODAY }), [])
eq('events default to none', brief(agendaFor({ tasks: [], today: TODAY })), [])
eq('isBusy', [isBusy({ kind: 'task' }), isBusy(EV), isBusy(HOL), isBusy({ kind: 'focus' })], [true, true, false, false])
const evOnly = agendaFor({ events: [EV, HOL], today: TODAY, now: at('09:40') })
eq('freeSlots never overlaps a 10:00-11:00 event', freeSlots(evOnly, at('09:40'), { durMin: 25, count: 3 }), ['11:00', '11:30', '12:00'])
eq('freeSlots: long task skips the event', freeSlots(evOnly, at('08:50'), { durMin: 50, count: 2 }), ['09:00', '11:00'])
eq('freeSlots: all-day events do not block', freeSlots(agendaFor({ events: [HOL], today: TODAY, now: at('09:40') }), at('09:40'), { durMin: 25, count: 1 }), ['10:00'])
const overlaps = (s, e) => s < EV.end && EV.start < e
for (const now of ['08:00', '09:20', '09:50', '10:30']) {
  const items = agendaFor({ events: [EV, HOL], today: TODAY, now: at(now) })
  const slots = freeSlots(items, at(now), { durMin: 40, count: 6 }).map(hm => at(hm))
  eq(`freeSlots from ${now}: no slot overlaps the event`, slots.filter(s => overlaps(s, s + 40 * 60000)), [])
  const ap = autoPlan({ tasks: [1, 2, 3, 4].map(n => ({ id: 't' + n, title: 'T' + n, est: 1 })), items, today: TODAY, now: at(now), focusLen: 25, buffer: 10 })
  eq(`autoPlan from ${now}: placed all`, ap.placed.length, 4)
  eq(`autoPlan from ${now}: nothing overlaps the event`, ap.placed.filter(p => overlaps(p.start, p.end)), [])
}
eq('autoPlan waits for the event to end (+buffer)', autoPlan({ tasks: [{ id: 'x', title: 'X' }], items: evOnly, today: TODAY, now: at('09:40'), focusLen: 25 }).placed.map(p => p.time), ['11:15'])
eq('clashWith sees events', clashWith(evOnly, TODAY, '10:30', 25)?.id, 'e-1')
eq('clashWith ignores all-day', clashWith(agendaFor({ events: [HOL], today: TODAY }), TODAY, '10:30', 25), null)
eq('nextUp: event in progress', [nextUp(evOnly, at('10:15'))?.item.id, nextUp(evOnly, at('10:15'))?.state], ['e-1', 'now'])
eq('nextUp: upcoming event', nextUp(evOnly, at('09:40'))?.item.id, 'e-1')
eq('nextUp ignores all-day', nextUp(agendaFor({ events: [HOL], today: TODAY, now: at('09:40') }), at('09:40')), null)

console.log(`${fail ? 'FAILED ' + fail + ', ' : ''}${pass} passed`)
if (fail) process.exit(1)
