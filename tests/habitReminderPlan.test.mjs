import { reminderPlan, notTodayPatch, closedToday, REST_CAP } from '../src/habitReminderPlan.js'
import { isDue } from '../src/habitStats.js'
import assert from 'node:assert/strict'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

// Wednesday 2026-12-02, 08:00 local
const NOW = new Date(2026, 11, 2, 8, 0)
const K0 = '2026-12-02', K1 = '2026-12-03', K2 = '2026-12-04'
const run = { id: 'run', name: 'Run', icon: '🏃', remind: '18:30', done: {} }
const done = (h, k) => !!h.done?.[k]
const plan = (habits, o = {}) => reminderPlan({ habits, habitDone: done, isDue, now: NOW, quiet: null, days: 3, ...o })
const days = p => p.map(x => x.day)

t('one reminder per day for the next 3 days at the saved time', () => {
  const p = plan([run])
  assert.deepEqual(days(p), [K0, K1, K2])
  assert.deepEqual(p.map(x => x.at), [new Date(2026, 11, 2, 18, 30), new Date(2026, 11, 3, 18, 30), new Date(2026, 11, 4, 18, 30)].map(Number))
})
t('body names the habit and says it is still open', () => assert.equal(plan([run])[0].body, '🏃 Run · still open today'))
t('extra fields: habit id and the day it is about', () => { const x = plan([run])[0]; assert.equal(x.habitId, 'run'); assert.equal(x.day, K0) })
t('no reminder field or a bad time: nothing', () => {
  assert.deepEqual(plan([{ ...run, remind: '' }]), [])
  assert.deepEqual(plan([{ ...run, remind: '7pm' }]), [])
})
t('done today: no reminder today, later days still planned', () => assert.deepEqual(days(plan([{ ...run, done: { [K0]: true } }])), [K1, K2]))
t('rested today: no reminder today', () => assert.deepEqual(days(plan([{ ...run, skip: { [K0]: true } }])), [K1, K2]))
t('rest day planned ahead: skipped on that day', () => assert.deepEqual(days(plan([{ ...run, skip: { [K1]: true } }])), [K0, K2]))
t('paused through tomorrow: only the day after', () => assert.deepEqual(days(plan([{ ...run, pausedFrom: K0, pausedUntil: K1 }])), [K2]))
t('not due: days schedule only on its weekdays (Wed=3, Fri=5)', () => assert.deepEqual(days(plan([{ ...run, schedule: { type: 'days', days: [3, 5] } }])), [K0, K2]))
t('weekly target met this week: no reminders this week', () => {
  const h = { ...run, schedule: { type: 'weekly', count: 2 }, done: { '2026-11-30': true, '2026-12-01': true } }
  assert.deepEqual(plan([h]), [])
})
t('weekly habit done today: no reminder today even though it stays "due"', () => {
  const h = { ...run, schedule: { type: 'weekly', count: 3 }, done: { [K0]: true } }
  assert.deepEqual(days(plan([h])), [K1, K2])
})
t('auto-tracked habit already met today: no reminder today', () => {
  const h = { ...run, auto: 'meditate' }
  const p = reminderPlan({ habits: [h], habitDone: (x, k) => x.auto === 'meditate' && k === K0, isDue, now: NOW, days: 3 })
  assert.deepEqual(days(p), [K1, K2])
})
t('time already passed today: starts tomorrow', () => assert.deepEqual(days(plan([run], { now: new Date(2026, 11, 2, 19, 0) })), [K1, K2]))
t('days limits the horizon', () => assert.deepEqual(days(plan([run], { days: 1 })), [K0]))
t('quiet hours hold a reminder until they end (same day)', () => {
  const p = plan([{ ...run, remind: '06:30' }], { now: new Date(2026, 11, 2, 5, 0), quiet: { from: '22:00', to: '07:00' } })
  assert.equal(p[0].at, +new Date(2026, 11, 2, 7, 0))
  assert.equal(p[0].day, K0)
})
t('quiet hours past midnight: held to the next morning, about that morning\'s day', () => {
  const p = plan([{ ...run, remind: '23:00' }], { quiet: { from: '22:00', to: '07:00' } })
  assert.equal(p[0].at, +new Date(2026, 11, 3, 7, 0))
  assert.equal(p[0].day, K1)
  assert.equal(new Set(p.map(x => x.day)).size, p.length)
})
t('quiet hours past midnight, synced before they end: this morning\'s held reminder is kept', () => {
  const p = plan([{ ...run, remind: '23:00' }], { now: new Date(2026, 11, 2, 6, 0), quiet: { from: '22:00', to: '07:00' } })
  assert.deepEqual(days(p), [K0, K1, K2])
  assert.equal(p[0].at, +new Date(2026, 11, 2, 7, 0))
  assert.deepEqual(p.map(x => (x.id - 50000) % 10), [0, 1, 2])
})
t('ids: slot*10 + day offset, inside 50000–89999', () => {
  const p = plan([run])
  assert.equal(p[1].id - p[0].id, 1); assert.equal(p[2].id - p[0].id, 2)
  assert.equal((p[0].id - 50000) % 10, 0)
})
t('ids: a habit keeps its ids when it is done or another habit changes', () => {
  const a = plan([run, { ...run, id: 'b', name: 'B' }]).filter(x => x.habitId === 'run')
  const b = plan([run, { ...run, id: 'b', name: 'B', done: { [K0]: true } }]).filter(x => x.habitId === 'run')
  assert.deepEqual(a.map(x => x.id), b.map(x => x.id))
})
t('ids: no collisions across 200 habits, all in range', () => {
  const hs = Array.from({ length: 200 }, (_, i) => ({ ...run, id: `h${i}`, name: `H${i}` }))
  const ids = plan(hs).map(x => x.id)
  assert.equal(ids.length, 600)
  assert.equal(new Set(ids).size, 600)
  assert.ok(ids.every(id => id >= 50000 && id <= 89999))
})
t('ids: same hash slot resolves deterministically, regardless of input order', () => {
  const hs = Array.from({ length: 200 }, (_, i) => ({ ...run, id: `h${i}` }))
  const byId = p => Object.fromEntries(p.map(x => [`${x.habitId}${x.day}`, x.id]))
  assert.deepEqual(byId(plan(hs)), byId(plan([...hs].reverse())))
})
t('sorted by time', () => {
  const p = plan([run, { ...run, id: 'w', name: 'Water', remind: '09:00' }])
  assert.deepEqual(p.map(x => x.at), [...p.map(x => x.at)].sort((a, b) => a - b))
})

t('closedToday: delivered reminders of habits done, rested or paused today are cleared; open ones stay', () => {
  const hs = [run, { ...run, id: 'a', done: { [K0]: true } }, { ...run, id: 'b', skip: { [K0]: true } }, { ...run, id: 'c', pausedUntil: K0 }, { ...run, id: 'd', remind: '' }]
  const base = id => plan(hs.map(h => ({ ...h, done: {}, skip: {}, pausedUntil: undefined, remind: '18:30' }))).find(x => x.habitId === id).id
  const delivered = ['run', 'a', 'b', 'c'].map(id => base(id) + 1) // scheduled yesterday as offset 1
  assert.deepEqual(closedToday(delivered, hs, done, K0).sort(), [base('a') + 1, base('b') + 1, base('c') + 1].sort())
})
t('closedToday: reminders of deleted habits or habits without a reminder time are cleared', () => {
  const id = plan([run])[0].id
  assert.deepEqual(closedToday([id], [], done, K0), [id])
  assert.deepEqual(closedToday([id], [{ ...run, remind: '' }], done, K0), [id])
})
t('notTodayPatch: marks today as a rest day, keeping other rest days', () =>
  assert.deepEqual(notTodayPatch({ ...run, skip: { '2026-11-20': true } }, K0, k => done(run, k)), { skip: { '2026-11-20': true, [K0]: true } }))
t('notTodayPatch: null once the 30-day rest cap is used', () => {
  const skip = Object.fromEntries(['2026-11-10', '2026-11-15', '2026-11-20', '2026-11-25'].map(k => [k, true]))
  assert.equal(REST_CAP, 4)
  assert.equal(notTodayPatch({ ...run, skip }, K0, () => false), null)
})
t('notTodayPatch: rest days that were also done, or older than 30 days, do not count', () => {
  const skip = Object.fromEntries(['2026-10-01', '2026-11-15', '2026-11-20', '2026-11-25'].map(k => [k, true]))
  assert.ok(notTodayPatch({ ...run, skip }, K0, k => k === '2026-11-25'))
})
t('notTodayPatch: unscheduled rest days do not count', () => {
  const skip = Object.fromEntries(['2026-11-10', '2026-11-15', '2026-11-20', '2026-11-25'].map(k => [k, true])) // Tue Sun Fri Wed
  assert.ok(notTodayPatch({ ...run, schedule: { type: 'days', days: [3] }, skip }, K0, () => false))
})
console.log(n, 'passed')
