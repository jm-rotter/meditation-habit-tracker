import { plannedForYou } from '../src/plannedForYou.js'

const TODAY = '2026-12-07', YDAY = '2026-12-06', TMR = '2026-12-08'
const at = (hm, d = 7) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, d, h, m).getTime() }
let fail = 0, n = 0
function eq(name, got, want) {
  n++
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const T = (id, extra = {}) => ({ id, title: id, done: false, created: 1, ...extra })
const woke = hm => ({ [TODAY]: { bed: at(hm) - 8 * 36e5, wake: at(hm), ms: 8 * 36e5 } })
const D = (o = {}) => ({ tasks: [], focus: [], sessions: [], events: [], settings: {}, sleep: woke('07:00'), phoneDays: {}, ...o })
const slots = p => p.placed.map(x => `${x.id}@${x.time}`)

// the smoke fixture's day: an overdue task, an appointment, a daily task
const DAY = [T('late', { due: YDAY, est: 3, urgent: true, important: true }), T('call', { due: TODAY, time: '15:30', urgent: true }), T('pages', { due: TODAY, important: true })]
{
  const p = plannedForYou(D({ tasks: DAY }), at('09:00'))
  eq('places the untimed today tasks, not the timed one', slots(p), ['late@09:00', 'pages@10:30'])
  eq('patches: overdue is planned for today, due today just gets a time', p.patches, [{ id: 'late', patch: { time: '09:00', today: TODAY } }, { id: 'pages', patch: { time: '10:30' } }])
  eq('day key', p.day, TODAY)
}
eq('an undated task planned for today gets due today (so reminders fire)', plannedForYou(D({ tasks: [T('a', { today: TODAY })] }), at('09:00')).patches, [{ id: 'a', patch: { time: '09:00', due: TODAY } }])
eq('only today’s tasks: later and someday tasks stay untouched', slots(plannedForYou(D({ tasks: [T('tmr', { today: TMR }), T('later', { due: TMR }), T('someday')] }), at('09:00'))), [])
eq('done tasks are never placed', slots(plannedForYou(D({ tasks: [T('a', { due: TODAY, done: true })] }), at('09:00'))), [])
eq('works around timed tasks', slots(plannedForYou(D({ tasks: [T('m', { due: TODAY, time: '09:00', est: 2 }), T('a', { due: TODAY })] }), at('09:00'))), ['a@10:00'])
eq('works around calendar events', slots(plannedForYou(D({ tasks: [T('a', { due: TODAY })], events: [{ kind: 'event', id: 'e', title: 'Standup', start: at('09:00'), end: at('09:45') }] }), at('09:00'))), ['a@10:00'])

// when it runs: once a day, after the day starts
eq('before wake: not yet', plannedForYou(D({ tasks: DAY }), at('06:30')), null)
eq('00:09 with no sleep data: not yet (day starts 07:00)', plannedForYou(D({ tasks: DAY, sleep: {} }), at('00:09')), null)
eq('from wake on it runs', slots(plannedForYou(D({ tasks: [T('a', { due: TODAY })], sleep: woke('06:10') }), at('06:10'))), ['a@06:15'])
eq('already planned today: nothing', plannedForYou(D({ tasks: DAY, settings: { dayPlan: { day: TODAY } } }), at('09:00')), null)
eq('yesterday’s plan does not count', slots(plannedForYou(D({ tasks: [T('a', { due: TODAY })], settings: { dayPlan: { day: YDAY } } }), at('09:00'))), ['a@09:00'])
eq('day already shut down: nothing', plannedForYou(D({ tasks: DAY, settings: { taskShutdown: TODAY } }), at('19:00')), null)
eq('no free slot: runs but places nothing', plannedForYou(D({ tasks: [T('a', { due: TODAY })] }), at('21:50')), { day: TODAY, placed: [], patches: [] })
eq('empty and missing stores never crash', plannedForYou({}, at('09:00')), { day: TODAY, placed: [], patches: [] })
eq('focus length shapes the blocks', slots(plannedForYou(D({ tasks: [T('a', { due: TODAY }), T('b', { due: TODAY })], settings: { focusLen: 50 } }), at('09:00'))), ['a@09:00', 'b@10:00'])

if (fail) { console.log(`${fail}/${n} failed`); process.exit(1) }
console.log(`plannedForYou: ${n} passed`)
