import { autoPlan, applyPatches } from '../src/autoPlan.js'
import { agendaFor } from '../src/agenda.js'

const TODAY = '2026-12-06', TMR = '2026-12-07'
const at = hm => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, 6, h, m).getTime() }
let fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const T = (id, est, extra = {}) => ({ id, title: id, est, done: false, due: TODAY, created: 1, ...extra })
const busy = (id, time, est = 1) => T(id, est, { time })
const run = (tasks, timed = [], now = '09:00', o = {}) => {
  const items = agendaFor({ tasks: timed, today: TODAY, focusLen: 25, now: at(now) })
  return autoPlan({ tasks, items, today: TODAY, now: at(now), focusLen: 25, ...o })
}
const slots = r => r.placed.map(p => `${p.id}@${p.time}`)

eq('no tasks', run([]), { placed: [], leftover: [] })
eq('first task starts at next :15 after now', slots(run([T('a', 1)], [], '09:07')), ['a@09:15'])
eq('now exactly on :15 starts now', slots(run([T('a', 1)], [], '09:15')), ['a@09:15'])
eq('buffer on: 10 min after a block, rounded to :15', slots(run([T('a', 1), T('b', 1)], [], '09:00')), ['a@09:00', 'b@09:45'])
eq('buffer off: back to back, rounded up', slots(run([T('a', 1), T('b', 1)], [], '09:00', { buffer: 0 })), ['a@09:00', 'b@09:30'])
eq('placed has start/end ms', run([T('a', 2)], [], '09:00').placed[0].end - run([T('a', 2)], [], '09:00').placed[0].start, 50 * 60000)
eq('never overlaps existing task (plus its buffer)', slots(run([T('a', 1)], [busy('m', '09:00', 2)], '09:00')), ['a@10:00'])
eq('fills the gap before a later meeting', slots(run([T('a', 1)], [busy('m', '10:00')], '09:00')), ['a@09:00'])
eq('every slot busy -> leftover', run([T('a', 1)], [busy('m', '09:00', 30)], '09:00'), { placed: [], leftover: ['a'] })
{ const r = run([T('big', 3), T('small', 1)], [busy('m', '10:00', 28)], '09:00'); eq('long task skipped, shorter later fits the gap (first-fit)', [slots(r), r.leftover], [['small@09:00'], ['big']]) }
eq('now 21:50: nothing fits before 22:00', run([T('a', 1)], [], '21:50'), { placed: [], leftover: ['a'] })
eq('block that would end after endHour is left over', run([T('a', 1)], [], '21:45').leftover, ['a'])
eq('fits ending by 22:00', slots(run([T('a', 1)], [], '21:30')), ['a@21:30'])
eq('order: overdue first then priority', slots(run([T('z', 1, { created: 5 }), T('late', 1, { due: '2026-12-05' })], [], '09:00')), ['late@09:00', 'z@09:45'])
eq('order is todayOrder (input order irrelevant)', slots(run([T('late', 1, { due: '2026-12-05' }), T('z', 1)], [], '09:00')), ['late@09:00', 'z@09:45'])

// peak window: heavy tasks (est >= 2 or important) go inside it first
const PEAK = { from: '10:00', to: '12:00' }
eq('peak: heavy task jumps into the window', slots(run([T('light', 1), T('big', 2)], [], '09:00', { peak: PEAK })), ['light@09:00', 'big@10:00'])
eq('peak: important task counts as heavy', slots(run([T('light', 1), T('imp', 1, { important: true })], [], '09:00', { peak: PEAK })), ['light@09:00', 'imp@10:00'])
eq('peak: light tasks keep their normal slots', slots(run([T('a', 1), T('b', 1)], [], '09:00', { peak: PEAK })), ['a@09:00', 'b@09:45'])
eq('peak: window busy -> heavy falls back to first-fit', slots(run([T('big', 2)], [busy('m', '10:00', 8)], '09:00', { peak: PEAK })), ['big@09:00'])
eq('peak: heavy that does not fit inside the window is placed normally', slots(run([T('huge', 6)], [], '09:00', { peak: PEAK })), ['huge@09:00'])
eq('peak: window already past starts from now', slots(run([T('big', 2)], [], '11:00', { peak: PEAK })), ['big@11:00'])
eq('no peak: identical output', run([T('light', 1), T('big', 2)], [], '09:00'), run([T('light', 1), T('big', 2)], [], '09:00', { peak: null }))

// dayStart: nothing is placed before the day starts (minutes from midnight)
eq('dayStart: at 00:09 nothing before 07:00', slots(run([T('a', 1), T('b', 1)], [], '00:09', { dayStart: 420 })), ['a@07:00', 'b@07:45'])
eq('dayStart: at 15:00 nothing before 15:00', slots(run([T('a', 1), T('b', 1)], [], '15:00', { dayStart: 900 })), ['a@15:00', 'b@15:45'])
eq('dayStart: earlier than now never moves before now', slots(run([T('a', 1)], [], '10:07', { dayStart: 420 })), ['a@10:15'])

// applyPatches
const rep = { id: 'r', repeat: 'daily', due: '2026-12-05' }, later = { id: 'l', due: TMR, today: TODAY }, plain = { id: 'p' }
eq('applyPatches maps via schedulePatch', applyPatches([rep, later, plain], [{ id: 'r', time: '10:00' }, { id: 'l', time: '11:00' }, { id: 'p', time: '12:00' }, { id: 'gone', time: '13:00' }], TODAY),
  [{ id: 'r', patch: { time: '10:00', today: TODAY } }, { id: 'l', patch: { time: '11:00', today: TODAY } }, { id: 'p', patch: { time: '12:00', due: TODAY } }])
if (fail) { console.log(fail + ' failed'); process.exit(1) }
console.log('autoPlan tests passed')
