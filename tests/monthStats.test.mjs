import assert from 'node:assert/strict'
import { monthKeys, monthSummary, earliestMonth, compareMonths } from '../src/monthStats.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const done = (h, k) => !!h.done[k]
const mk = (id, schedule, ticks, extra = {}) => ({ id, name: id, icon: '•', color: '#fff', created: '2026-01-01', schedule, done: Object.fromEntries(ticks.map(k => [k, true])), ...extra })
const base = { habits: [], habitDone: done, minutesByDay: {}, focusByDay: {}, tasks: [], moods: {}, journal: [] }
const nov = { year: 2026, month0: 10, today: '2026-12-06' }
const novDays = (...ds) => ds.map(x => `2026-11-${String(x).padStart(2, '0')}`)

t('monthKeys: February 2028 (leap year) has 29 keys', () => {
  const k = monthKeys(2028, 1)
  assert.equal(k.length, 29); assert.equal(k[0], '2028-02-01'); assert.equal(k[28], '2028-02-29')
})
t('monthKeys: December spans 31 days', () => assert.equal(monthKeys(2026, 11).length, 31))
t('the current month stops at today and is flagged current', () => {
  const s = monthSummary({ ...base, minutesByDay: { '2026-12-02': 5 } }, { year: 2026, month0: 11, today: '2026-12-06' })
  assert.equal(s.keys.length, 6); assert.equal(s.keys[5], '2026-12-06'); assert.equal(s.current, true)
  assert.equal(monthSummary(base, nov).current, false)
  assert.equal(monthSummary(base, nov).keys.length, 30)
})
t('a month with no data is empty', () => {
  const s = monthSummary(base, nov)
  assert.equal(s.empty, true); assert.equal(s.moodAvg, null); assert.equal(s.bestDay, null); assert.deepEqual(s.moodCounts, [0, 0, 0, 0, 0])
})
t('habits due but never ticked still count as an empty month', () => {
  assert.equal(monthSummary({ ...base, habits: [mk('a', { type: 'daily' }, [])] }, nov).empty, true)
})
t('meditation minutes, days and focus sum over the month only', () => {
  const s = monthSummary({ ...base, minutesByDay: { '2026-11-01': 10, '2026-11-30': 5, '2026-10-31': 99, '2026-12-01': 99 }, focusByDay: { '2026-11-03': 25 } }, nov)
  assert.equal(s.med, 15); assert.equal(s.medDays, 2); assert.equal(s.focusMin, 25); assert.equal(s.empty, false)
})
t('weekly-count habit: target applies per calendar week, not once for the whole month', () => {
  // Nov 2026: Sun 1 (week of Oct 26), weeks Mon 2, 9, 16, 23, then Mon 30 alone
  const ticks = novDays(2, 3, 4, 9, 10, 11, 16, 17, 18, 23, 24, 25)
  const s = monthSummary({ ...base, habits: [mk('w', { type: 'weekly', count: 3 }, ticks)] }, nov)
  const p = s.perHabit[0]
  assert.equal(p.done, 12); assert.ok(p.due >= 12, `due ${p.due}`)
  assert.equal(p.due, 14) // 4 full weeks × 3 + Sun 1 (1 day) + Mon 30 (1 day)
})
t('a habit created mid-month is not due before its created date', () => {
  const s = monthSummary({ ...base, habits: [mk('a', { type: 'daily' }, novDays(20, 21), { created: '2026-11-16' })] }, nov)
  assert.equal(s.perHabit[0].due, 15); assert.equal(s.perHabit[0].done, 2)
})
t('rest days are not due', () => {
  const s = monthSummary({ ...base, habits: [mk('a', { type: 'daily' }, [], { skip: { '2026-11-05': true, '2026-11-06': true } })] }, nov)
  assert.equal(s.perHabit[0].due, 28)
})
t('habitRate is done/due across habits, null without habits', () => {
  const s = monthSummary({ ...base, habits: [mk('a', { type: 'daily' }, novDays(...Array.from({ length: 15 }, (_, i) => i + 1)))] }, nov)
  assert.equal(s.habitRate, 0.5)
  assert.equal(monthSummary(base, nov).habitRate, null)
})
t('bestRun: longest run of consecutive done days; rest days neither extend nor break it', () => {
  const h = mk('a', { type: 'daily' }, novDays(1, 2, 3, 5, 6, 8, 9, 10, 11), { skip: { '2026-11-07': true } })
  const s = monthSummary({ ...base, habits: [h] }, nov)
  assert.equal(s.perHabit[0].bestRun, 6) // 5,6,(7 rest),8,9,10,11
})
t('bestRun: days off a days-schedule do not break the run', () => {
  const h = mk('r', { type: 'days', days: [1, 3, 5] }, novDays(2, 4, 6, 9), {})
  assert.equal(monthSummary({ ...base, habits: [h] }, nov).perHabit[0].bestRun, 4)
})
t('mood average and counts for each of the 5 levels', () => {
  const s = monthSummary({ ...base, moods: { '2026-11-01': 5, '2026-11-02': 4, '2026-11-03': 4, '2026-11-04': 1, '2026-12-01': 2 } }, nov)
  assert.deepEqual(s.moodCounts, [1, 0, 0, 2, 1]); assert.equal(s.moodAvg, 3.5); assert.equal(s.moodDays, 4)
})
t('each completion of a repeating task counts', () => {
  const ts = k => new Date(`${k}T10:00:00`).getTime()
  const tasks = [
    { id: 'r', repeat: { every: 'day' }, done: false, completions: [ts('2026-11-02'), ts('2026-11-03'), ts('2026-10-30')] },
    { id: 'o', done: true, doneAt: ts('2026-11-20') },
    { id: 'x', done: false },
  ]
  assert.equal(monthSummary({ ...base, tasks }, nov).tasks, 3)
})
t('journal entries in the month', () => {
  const s = monthSummary({ ...base, journal: [{ date: '2026-11-04' }, { date: '2026-12-01' }] }, nov)
  assert.equal(s.journal, 1)
})
t('unlocked awards are not part of the month summary (they live in Achievements)', () => {
  const s = monthSummary({ ...base, badges: { first: '2026-11-09' } }, nov)
  assert.equal(s.badgeIds, undefined); assert.equal(s.empty, true)
})
t('bestDay is the day with the most meditation + focus', () => {
  const s = monthSummary({ ...base, minutesByDay: { '2026-11-03': 10, '2026-11-04': 5 }, focusByDay: { '2026-11-04': 30 } }, nov)
  assert.equal(s.bestDay, '2026-11-04')
})
t('earliestMonth: earliest key across data, falls back to the current month', () => {
  const ts = k => new Date(`${k}T10:00:00`).getTime()
  assert.deepEqual(earliestMonth({ sessions: [], moods: {}, habits: [], focus: [], journal: [], tasks: [] }, '2026-12-06'), { year: 2026, month0: 11 })
  assert.deepEqual(earliestMonth({}, '2026-12-06'), { year: 2026, month0: 11 })
  assert.deepEqual(earliestMonth({ sessions: [{ date: '2026-10-03' }], moods: { '2026-09-30': 3 } }, '2026-12-06'), { year: 2026, month0: 8 })
  assert.deepEqual(earliestMonth({ habits: [{ created: '2026-07-04', done: { '2026-08-01': true } }] }, '2026-12-06'), { year: 2026, month0: 6 })
  assert.deepEqual(earliestMonth({ tasks: [{ completions: [ts('2025-12-31')] }] }, '2026-12-06'), { year: 2025, month0: 11 })
  assert.deepEqual(earliestMonth({ focus: [{ date: '2026-11-01' }], journal: [{ date: '2026-10-15' }] }, '2026-12-06'), { year: 2026, month0: 9 })
})
t('compareMonths: deltas, null when the previous month has no data', () => {
  const cur = monthSummary({ ...base, minutesByDay: { '2026-11-01': 50 }, moods: { '2026-11-01': 4 } }, nov)
  const prev = monthSummary({ ...base, minutesByDay: { '2026-10-01': 10 } }, { ...nov, month0: 9 })
  const c = compareMonths(cur, prev)
  assert.equal(c.med, 40); assert.equal(c.medDays, 0); assert.equal(c.moodAvg, null); assert.equal(c.habitRate, null)
  const none = compareMonths(cur, monthSummary(base, { ...nov, month0: 9 }))
  assert.ok(Object.values(none).every(v => v === null))
})

console.log(`${n} passed`)
