import assert from 'node:assert/strict'
import { monthKeys, periodKeys, periodSummary, prevKeys, earliestKey, firstOffset, defaultOffset, comparePeriods, pickTiles, highlight } from '../src/monthStats.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const done = (h, k) => !!h.done[k]
const mk = (id, schedule, ticks, extra = {}) => ({ id, name: id, icon: '•', color: '#fff', created: '2026-01-01', schedule, done: Object.fromEntries(ticks.map(k => [k, true])), ...extra })
const base = { habits: [], habitDone: done, minutesByDay: {}, focusByDay: {}, tasks: [], moods: {}, journal: [] }
// 2026-12-06 is a Sunday
const today = '2026-12-06'
const novDays = (...ds) => ds.map(x => `2026-11-${String(x).padStart(2, '0')}`)
const nov = d => periodSummary(d, monthKeys(2026, 10), { today })

t('monthKeys: February 2028 (leap year) has 29 keys', () => {
  const k = monthKeys(2028, 1)
  assert.equal(k.length, 29); assert.equal(k[0], '2028-02-01'); assert.equal(k[28], '2028-02-29')
})
t('periodKeys week: the calendar week holding today, then the ones before', () => {
  const w = periodKeys('week', 0, { today, weekStart: 1 })
  assert.deepEqual([w.keys[0], w.keys[6], w.current], ['2026-11-30', '2026-12-06', true])
  const p = periodKeys('week', -1, { today, weekStart: 1 })
  assert.deepEqual([p.keys[0], p.keys[6], p.current], ['2026-11-23', '2026-11-29', false])
  assert.equal(periodKeys('week', 0, { today, weekStart: 0 }).keys[0], '2026-12-06')
})
t('periodKeys month: every day of the month, across a year boundary', () => {
  const m = periodKeys('month', 0, { today })
  assert.deepEqual([m.keys.length, m.keys[0], m.current], [31, '2026-12-01', true])
  assert.equal(periodKeys('month', -1, { today }).keys[0], '2026-11-01')
  assert.equal(periodKeys('month', -12, { today }).keys[0], '2025-12-01')
})
t('periodSummary: only days up to today count; the habit days still show the whole period', () => {
  const keys = periodKeys('week', 0, { today: '2026-12-02' }).keys
  const s = periodSummary({ ...base, minutesByDay: { '2026-12-01': 5, '2026-12-04': 9 }, habits: [mk('a', { type: 'daily' }, ['2026-11-30'])] }, keys, { today: '2026-12-02' })
  assert.deepEqual([s.elapsed, s.current, s.med], [3, true, 5])
  assert.equal(s.perHabit[0].days.length, 7); assert.equal(s.perHabit[0].days[6].state, 'future')
  assert.equal(nov(base).current, false); assert.equal(nov(base).elapsed, 30)
})
t('a period with no data is empty', () => {
  const s = nov(base)
  assert.equal(s.empty, true); assert.equal(s.moodAvg, null); assert.equal(s.bestDay, null)
})
t('habits due but never ticked still count as an empty period', () => {
  assert.equal(nov({ ...base, habits: [mk('a', { type: 'daily' }, [])] }).empty, true)
})
t('meditation minutes, days and focus sum over the period only', () => {
  const s = nov({ ...base, minutesByDay: { '2026-11-01': 10, '2026-11-30': 5, '2026-10-31': 99, '2026-12-01': 99 }, focusByDay: { '2026-11-03': 25 } })
  assert.equal(s.med, 15); assert.equal(s.medDays, 2); assert.equal(s.focusMin, 25); assert.equal(s.focusDays, 1); assert.equal(s.empty, false)
})
t('weekly-count habit: target applies per calendar week, not once for the whole month', () => {
  const ticks = novDays(2, 3, 4, 9, 10, 11, 16, 17, 18, 23, 24, 25)
  const p = nov({ ...base, habits: [mk('w', { type: 'weekly', count: 3 }, ticks)] }).perHabit[0]
  assert.equal(p.done, 12); assert.equal(p.due, 14) // 4 full weeks × 3 + Sun 1 (1 day) + Mon 30 (1 day)
})
t('a habit created mid-month is not due before its created date; rest days are not due', () => {
  assert.deepEqual((({ due, done }) => [due, done])(nov({ ...base, habits: [mk('a', { type: 'daily' }, novDays(20, 21), { created: '2026-11-16' })] }).perHabit[0]), [15, 2])
  assert.equal(nov({ ...base, habits: [mk('a', { type: 'daily' }, [], { skip: { '2026-11-05': true, '2026-11-06': true } })] }).perHabit[0].due, 28)
})
t('habitRate is done/due across habits, null without habits', () => {
  assert.equal(nov({ ...base, habits: [mk('a', { type: 'daily' }, novDays(...Array.from({ length: 15 }, (_, i) => i + 1)))] }).habitRate, 0.5)
  assert.equal(nov(base).habitRate, null)
})
t('bestRun: rest days and days off a days-schedule neither extend nor break a run', () => {
  assert.equal(nov({ ...base, habits: [mk('a', { type: 'daily' }, novDays(1, 2, 3, 5, 6, 8, 9, 10, 11), { skip: { '2026-11-07': true } })] }).perHabit[0].bestRun, 6)
  assert.equal(nov({ ...base, habits: [mk('r', { type: 'days', days: [1, 3, 5] }, novDays(2, 4, 6, 9))] }).perHabit[0].bestRun, 4)
})
t('mood average and mood days', () => {
  const s = nov({ ...base, moods: { '2026-11-01': 5, '2026-11-02': 4, '2026-11-03': 4, '2026-11-04': 1, '2026-12-01': 2 } })
  assert.equal(s.moodAvg, 3.5); assert.equal(s.moodDays, 4)
})
t('each completion of a repeating task counts; taskDays counts distinct days', () => {
  const ts = k => new Date(`${k}T10:00:00`).getTime()
  const tasks = [
    { id: 'r', repeat: { every: 'day' }, done: false, completions: [ts('2026-11-02'), ts('2026-11-03'), ts('2026-10-30')] },
    { id: 'o', done: true, doneAt: ts('2026-11-03') },
    { id: 'x', done: false },
  ]
  const s = nov({ ...base, tasks })
  assert.equal(s.tasks, 3); assert.equal(s.taskDays, 2)
})
t('journal entries and the days they were written', () => {
  const s = nov({ ...base, journal: [{ date: '2026-11-04' }, { date: '2026-11-04' }, { date: '2026-12-01' }] })
  assert.equal(s.journal, 2); assert.equal(s.journalDays, 1)
})
t('bestDay is the day with the most meditation + focus', () => {
  assert.equal(nov({ ...base, minutesByDay: { '2026-11-03': 10, '2026-11-04': 5 }, focusByDay: { '2026-11-04': 30 } }).bestDay, '2026-11-04')
})
t('prevKeys: the current period compares with the same days of the one before', () => {
  assert.deepEqual(prevKeys('week', 0, { today: '2026-12-02', weekStart: 1 }), ['2026-11-23', '2026-11-24', '2026-11-25'])
  assert.equal(prevKeys('week', -1, { today, weekStart: 1 }).length, 7)
  assert.deepEqual(prevKeys('month', 0, { today }), monthKeys(2026, 10).slice(0, 6))
  assert.equal(prevKeys('month', 0, { today: '2027-03-31' }).length, 28)
  assert.equal(prevKeys('month', -1, { today }).length, 31)
})
t('earliestKey: earliest day across data, falls back to today', () => {
  const ts = k => new Date(`${k}T10:00:00`).getTime()
  assert.equal(earliestKey({}, today), today)
  assert.equal(earliestKey({ sessions: [{ date: '2026-10-03' }], moods: { '2026-09-30': 3 } }, today), '2026-09-30')
  assert.equal(earliestKey({ habits: [{ created: '2026-07-04', done: { '2026-08-01': true } }] }, today), '2026-07-04')
  assert.equal(earliestKey({ tasks: [{ completions: [ts('2025-12-31')] }] }, today), '2025-12-31')
  assert.equal(earliestKey({ focus: [{ date: '2026-11-01' }], journal: [{ date: '2026-10-15' }] }, today), '2026-10-15')
})
t('firstOffset: how many periods back the earliest day is', () => {
  assert.equal(firstOffset('week', '2026-11-23', { today, weekStart: 1 }), -1)
  assert.equal(firstOffset('week', '2026-11-30', { today, weekStart: 1 }), 0)
  assert.equal(firstOffset('month', '2025-12-31', { today }), -12)
  assert.equal(firstOffset('month', today, { today }), 0)
})
t('defaultOffset: opens on the last full period while the current one is under 3 days old', () => {
  const opts = { today: '2026-12-08', weekStart: 1, first: -5 } // Tuesday: 2 days in
  assert.equal(defaultOffset('week', opts), -1)
  assert.equal(defaultOffset('week', { ...opts, today: '2026-12-09' }), 0)
  assert.equal(defaultOffset('month', { ...opts, today: '2026-12-02' }), -1)
  assert.equal(defaultOffset('month', { ...opts, today: '2026-12-03' }), 0)
  assert.equal(defaultOffset('week', { ...opts, first: 0 }), 0) // nothing before to show
})
t('comparePeriods: deltas, null when the previous period has no data', () => {
  const cur = nov({ ...base, minutesByDay: { '2026-11-01': 50 }, moods: { '2026-11-01': 4 } })
  const prev = periodSummary({ ...base, minutesByDay: { '2026-10-01': 10 } }, monthKeys(2026, 9), { today })
  const c = comparePeriods(cur, prev)
  assert.equal(c.med, 40); assert.equal(c.moodAvg, null); assert.equal(c.habitRate, null)
  assert.ok(Object.values(comparePeriods(cur, periodSummary(base, monthKeys(2026, 9), { today }))).every(v => v === null))
})
const sum = o => ({ habitRate: null, med: 0, medDays: 0, focusMin: 0, focusDays: 0, tasks: 0, taskDays: 0, moodAvg: null, moodDays: 0, journal: 0, journalDays: 0, ...o })
t('pickTiles: habits first, then what was used on the most days, at most 4', () => {
  assert.deepEqual(pickTiles(sum({ habitRate: 0.5, med: 10, medDays: 1, focusMin: 50, focusDays: 4, tasks: 3, taskDays: 2 }), 'week'), ['habits', 'focus', 'tasks', 'med'])
  assert.deepEqual(pickTiles(sum({ habitRate: 0.5, med: 10, medDays: 1, focusMin: 50, focusDays: 4, tasks: 3, taskDays: 2, moodAvg: 3, moodDays: 20, journal: 5, journalDays: 5 }), 'month'), ['habits', 'mood', 'journal', 'focus'])
})
t('pickTiles: mood and journal only in a month; nothing logged, no tile', () => {
  assert.deepEqual(pickTiles(sum({ moodAvg: 4, moodDays: 7, journal: 2, journalDays: 2, med: 5, medDays: 1 }), 'week'), ['med'])
  assert.deepEqual(pickTiles(sum({}), 'month'), [])
})
t('pickTiles: ties keep the usual order', () => {
  assert.deepEqual(pickTiles(sum({ med: 5, medDays: 2, focusMin: 5, focusDays: 2, tasks: 2, taskDays: 2 }), 'week'), ['focus', 'tasks', 'med'])
})
t('highlight: a run of 5+ days beats the best day; nothing logged, no highlight', () => {
  const h = (bestRun, id = 'a') => ({ id, name: id, icon: '•', bestRun })
  assert.deepEqual(highlight({ perHabit: [h(2), h(6, 'b')], bestDay: '2026-11-03' }), { kind: 'run', habit: h(6, 'b') })
  assert.deepEqual(highlight({ perHabit: [h(4)], bestDay: '2026-11-03' }), { kind: 'day', key: '2026-11-03' })
  assert.equal(highlight({ perHabit: [h(1)], bestDay: null }), null)
})

console.log(`${n} passed`)
