import { widgetPayload } from '../src/widgetData.js'

const TODAY = '2026-12-06', Y = '2026-12-05'
const at = (hm, k = TODAY) => { const [y, m, d] = k.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime() }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const pick = (o, ...ks) => Object.fromEntries(ks.map(k => [k, o[k]]))

const habitDone = (h, k) => !!h.done?.[k]
const base = (extra = {}) => ({
  tasks: [], habits: [], goals: [], sleep: {}, phone: { days: {} }, settings: { goal: 10 },
  todayMinutes: 4.6, todayFocus: 25.2, streak: 3, habitDone, ...extra,
})
const NOW = at('13:00')

// ---- old data (no goals, no sleep): same widget as before, new pieces empty ----
const old = widgetPayload(base({ tasks: [{ id: 1, title: 'Buy milk', today: TODAY }] }), NOW)
eq('old keys', pick(old, 'minutes', 'goal', 'streak', 'focus', 'screenMs', 'habitsDone', 'habitsTotal', 'next', 'tasksLeft'),
  { minutes: 5, goal: 10, streak: 3, focus: 25, screenMs: 0, habitsDone: 0, habitsTotal: 0, next: 'Buy milk', tasksLeft: 1 })
eq('old: new pieces empty', pick(old, 'nextAt', 'nextEnd', 'goalsLine', 'sleepLine', 'habitsList'), { nextAt: '', nextEnd: 0, goalsLine: '', sleepLine: '', habitsList: '' })
eq('empty day', pick(widgetPayload(base(), NOW), 'next', 'tasksLeft', 'nextAt'), { next: '', tasksLeft: 0, nextAt: '' })
eq('screen ms from today only', widgetPayload(base({ phone: { days: { [TODAY]: { totalMs: 5e6 }, [Y]: { totalMs: 9e6 } } } }), NOW).screenMs, 5e6)

// ---- next up: the timed task on the clock wins over list order ----
const tasks = [
  { id: 1, title: 'Buy milk', today: TODAY },
  { id: 2, title: 'Call Sam', due: TODAY, time: '14:00' },
  { id: 3, title: 'Standup', due: TODAY, time: '09:00' },
  { id: 4, title: 'Done thing', due: TODAY, time: '15:00', done: true },
  { id: 5, title: 'Tomorrow', due: '2026-12-07', time: '10:00' },
]
const p = widgetPayload(base({ tasks }), NOW)
eq('next timed', pick(p, 'next', 'nextAt', 'tasksLeft'), { next: 'Call Sam', nextAt: '2:00pm', tasksLeft: 3 })
eq('nextEnd = start + length', p.nextEnd, at('14:25'))
eq('in progress counts as next', pick(widgetPayload(base({ tasks }), at('14:10')), 'next', 'nextAt'), { next: 'Call Sam', nextAt: '2:00pm' })
eq('after the last timed one: falls back to the list', pick(widgetPayload(base({ tasks }), at('16:00')), 'next', 'nextAt', 'nextEnd'), { next: 'Buy milk', nextAt: '', nextEnd: 0 })
eq('morning: earliest first', pick(widgetPayload(base({ tasks }), at('08:00')), 'next', 'nextAt'), { next: 'Standup', nextAt: '9:00am' })
eq('focusLen sets length', widgetPayload(base({ tasks, settings: { goal: 10, focusLen: 50 } }), NOW).nextEnd, at('14:50'))

// ---- goals ----
const goals = [
  { id: 'g1', text: 'Sleep 7h', rule: { kind: 'sleep', minutes: 420 } },
  { id: 'g2', text: 'Read', rule: { kind: 'habit', name: 'Read' }, habitId: 'h1' },
  { id: 'g3', text: 'Paused', rule: { kind: 'sleep', minutes: 420 }, paused: true },
  { id: 'g4', text: 'Nonsense', rule: null },
]
const habits = [
  { id: 'h1', name: 'Read', icon: '📖', done: {} },
  { id: 'h2', name: 'Walk', icon: '🚶', done: { [TODAY]: true } },
  { id: 'h3', name: 'Stretch', icon: '🧘', done: {} },
  { id: 'h4', name: 'Water', icon: '💧', done: {} },
  { id: 'h5', name: 'Floss', icon: '🦷', done: {} },
  { id: 'h6', name: 'Weekends', icon: '🌴', done: {}, schedule: { type: 'days', days: [1] } }, // Monday only; TODAY is Sunday
]
const sleep = { [TODAY]: { ms: (7 * 60 + 20) * 60000 } }
const full = widgetPayload(base({ goals, habits, sleep }), NOW)
eq('goals line counts tracked, unpaused goals', full.goalsLine, 'Goals 2/2 on track')
eq('sleep line', full.sleepLine, 'Slept 7h 20m')
eq('habits counted', pick(full, 'habitsDone', 'habitsTotal'), { habitsDone: 1, habitsTotal: 5 })
eq('habits list: up to 3 due and open', full.habitsList, '📖 Read\n🧘 Stretch\n💧 Water')
const short = widgetPayload(base({ goals, habits, sleep: { [TODAY]: { ms: 5 * 3600000 } } }), NOW)
eq('short sleep breaks the sleep goal', short.goalsLine, 'Goals 1/2 on track')
eq('5h exact', short.sleepLine, 'Slept 5h')
eq('yesterday sleep is not last night', widgetPayload(base({ sleep: { [Y]: { ms: 8 * 3600000 } } }), NOW).sleepLine, '')
const noSleep = widgetPayload(base({ goals: [goals[0]], phone: { days: {} } }), NOW)
eq('untracked goals collapse', noSleep.goalsLine, '')
eq('all habits done: empty list', widgetPayload(base({ habits: [habits[1]] }), NOW).habitsList, '')

console.log(`widgetData: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
