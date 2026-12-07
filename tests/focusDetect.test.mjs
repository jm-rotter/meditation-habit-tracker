import { detectFocus, detectMessage, plannedBlocks } from '../src/focusDetect.js'

let fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const DAY = '2026-12-07', PREV = '2026-12-06'
const at = (hm, d = 7) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, d, h, m).getTime() }
const MIN = 60000
const now = at('22:00')
const task = (time, mins, extra = {}) => ({ id: 't' + time, title: 'Finish the project proposal', time, mins, due: DAY, done: false, ...extra })
const gap = (a, b, d) => [at(a, d), at(b, d)]
const run = (o = {}) => detectFocus({ day: DAY, tasks: [], focus: [], events: [], gaps: [], now, ...o })
const pick = (list, ...keys) => list.map(e => Object.fromEntries(keys.map(k => [k, e[k]])))

// the planned slot 09:30-11:00 with the phone down 09:40-10:58: 78 min overlap, logged as 75
const proposal = task('09:30', 90)
const one = run({ tasks: [proposal], gaps: [gap('09:40', '10:58')] })
eq('logs the overlap, rounded down to 5', one, [{
  minutes: 75, taskId: 't09:30', label: 'Finish the project proposal', completed: true, date: DAY,
  ts: at('10:58'), start: at('09:40'), end: at('10:58'), auto: true, gapKey: 't09:30@' + at('09:40'),
}])
eq('message', detectMessage(one), 'Phone down during “Finish the project proposal” · logged 75 min focus')
eq('message for several', detectMessage([{ minutes: 30, label: 'A' }, { minutes: 45, label: 'B' }]), 'Phone down during 2 tasks · logged 75 min focus')

// what does not count
eq('lunch gap with no task', run({ gaps: [gap('12:00', '13:00')] }), [])
eq('untimed task', run({ tasks: [task(undefined, 60)], gaps: [gap('09:00', '11:00')] }), [])
eq('task planned for another day', run({ tasks: [task('09:30', 90, { due: '2026-12-08' })], gaps: [gap('09:30', '11:00')] }), [])
eq('meeting event during the task', run({
  tasks: [task('10:00', 60)], gaps: [gap('10:00', '11:00')],
  events: [{ kind: 'event', id: 'e-1', title: 'Team sync', start: at('10:00'), end: at('11:00'), allDay: false }],
}), [])
eq('all-day events do not block', run({
  tasks: [task('10:00', 60)], gaps: [gap('10:00', '11:00')],
  events: [{ kind: 'event', id: 'e-2', title: 'Holiday', start: at('00:00'), end: at('00:00', 8), allDay: true }],
}).length, 1)
eq('a meeting over half the slot leaves too little', run({
  tasks: [task('10:00', 60)], gaps: [gap('10:00', '11:00')],
  events: [{ kind: 'event', id: 'e-3', title: '1:1', start: at('10:00'), end: at('10:35'), allDay: false }],
}), [])
eq('gap under 25 min', run({ tasks: [task('10:00', 30)], gaps: [gap('10:00', '10:24')] }), [])
eq('overlap under half the slot', run({ tasks: [task('10:00', 120)], gaps: [gap('10:00', '10:55')] }), [])
eq('a night gap is not focus', run({ tasks: [task('07:00', 60)], gaps: [[at('23:30', 6), at('08:00')]] }), [])
eq('a gap before 07:00 is not focus', run({ tasks: [task('07:00', 60)], gaps: [gap('06:50', '08:00')] }), [])
eq('clipped at 21:00', pick(run({ tasks: [task('20:00', 60)], gaps: [gap('20:00', '23:00')], now: at('23:30') }), 'minutes', 'end'), [{ minutes: 60, end: at('21:00') }])
eq('gap still running (ends after now)', run({ tasks: [task('09:00', 60)], gaps: [gap('09:00', '10:00')], now: at('09:50') }), [])
eq('already handled (seen)', run({ tasks: [proposal], gaps: [gap('09:40', '10:58')], seen: { ['t09:30@' + at('09:40')]: DAY } }), [])

// focus already logged
const session = { id: 'f1', minutes: 30, ts: at('10:00'), date: DAY, completed: true }
eq('only the part no session covers', pick(run({ tasks: [proposal], focus: [session], gaps: [gap('09:30', '11:00')] }), 'minutes', 'start', 'end'),
  [{ minutes: 60, start: at('10:00'), end: at('11:00') }])
eq('fully covered by a session', run({ tasks: [task('10:00', 30)], focus: [{ ...session, ts: at('10:30'), minutes: 30 }], gaps: [gap('10:00', '10:30')] }), [])
eq('a second run after the first adds nothing', run({ tasks: [proposal], focus: one, gaps: [gap('09:40', '10:58')] }), [])

// tasks that are done still count on the day they were planned
const doneAt = at('11:05')
eq('done task', run({ tasks: [{ ...proposal, done: true, doneAt }], gaps: [gap('09:30', '11:00')] }).length, 1)
eq('repeating task done today (rolled forward)', run({ tasks: [{ ...proposal, due: '2026-12-08', repeat: 'day', completions: [doneAt], doneAt }], gaps: [gap('09:30', '11:00')] }).length, 1)
eq('done before its slot does not count', run({ tasks: [{ ...proposal, done: true, doneAt: at('09:00') }], gaps: [gap('09:30', '11:00')] }), [])
eq('repeating task done before its slot', run({ tasks: [{ ...proposal, due: '2026-12-08', repeat: 'day', completions: [at('09:00')], doneAt: at('09:00') }], gaps: [gap('09:30', '11:00')] }), [])
eq('timer round (ts = its end) is not counted again', run({ tasks: [task('10:00', 60)], focus: [{ minutes: 25, ts: at('10:25') }], gaps: [gap('10:00', '10:45')] }).map(f => f.minutes), [20])
eq('done task with a time for a later day', run({ tasks: [{ ...proposal, due: '2026-12-10', done: true, doneAt }], gaps: [gap('09:30', '11:00')] }), [])
eq('task length from focus rounds', pick(run({ tasks: [task('09:00', undefined, { est: 2 })], gaps: [gap('09:00', '10:30')], focusLen: 25 }), 'minutes'), [{ minutes: 50 }])

// gaps and tasks together
eq('a quick glance (2 min) does not split the gap', pick(run({ tasks: [proposal], gaps: [gap('09:30', '10:10'), gap('10:12', '11:00')] }), 'minutes', 'start', 'end'),
  [{ minutes: 90, start: at('09:30'), end: at('11:00') }])
eq('two tasks in one long gap', pick(run({ tasks: [task('09:00', 60, { id: 'a', title: 'A' }), task('10:00', 60, { id: 'b', title: 'B' })], gaps: [gap('09:00', '11:00')] }), 'taskId', 'minutes'),
  [{ taskId: 'a', minutes: 60 }, { taskId: 'b', minutes: 60 }])
eq('two tasks in the same slot: minutes counted once', pick(run({ tasks: [task('09:00', 60, { id: 'a', title: 'A' }), task('09:00', 60, { id: 'b', title: 'B' })], gaps: [gap('09:00', '10:00')] }), 'taskId', 'minutes'),
  [{ taskId: 'a', minutes: 60 }])
eq('yesterday', run({ day: PREV, tasks: [task('09:30', 90, { due: PREV })], gaps: [gap('09:30', '11:00', 6)] })[0]?.date, PREV)
eq('junk gaps ignored', run({ tasks: [proposal], gaps: [null, [5], 'x', [at('11:00'), at('10:00')]] }), [])

eq('blocks: open timed task planned today', plannedBlocks([task('09:30', 90, { due: undefined, today: DAY })], DAY).map(b => [b.start, b.end]), [[at('09:30'), at('11:00')]])

if (fail) { console.log(`focusDetect: ${fail} failed`); process.exit(1) }
console.log('focusDetect: all passed')
