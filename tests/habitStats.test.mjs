import assert from 'node:assert/strict'
import { habitStreak, habitStats, isDue, allDueDone, weekProgress, isSkipped, weekHasSkip } from '../src/habitStats.js'

// 2026-12-06 is a Sunday. Weeks start Monday (weekStart 1) unless noted.
const today = '2026-12-06'
const opts = { today, weekStart: 1 }
const mk = (schedule, keys, created = '2026-10-01') => ({ id: 'x', name: 't', created, schedule, done: Object.fromEntries(keys.map(k => [k, true])) })
const doneOf = h => k => !!h.done[k]
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

// ---- daily ----
t('daily: legacy habit without schedule, today done', () => {
  const h = mk(undefined, ['2026-12-04', '2026-12-05', '2026-12-06']); delete h.schedule
  assert.equal(habitStreak(h, doneOf(h), opts), 3)
})
t('daily: today not done yet does not break', () => {
  const h = mk({ type: 'daily' }, ['2026-12-03', '2026-12-04', '2026-12-05'])
  assert.equal(habitStreak(h, doneOf(h), opts), 3)
})
t('daily: a missed day breaks', () => {
  const h = mk({ type: 'daily' }, ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'])
  assert.equal(habitStreak(h, doneOf(h), opts), 2)
  const s = habitStats(h, doneOf(h), opts)
  assert.equal(s.best, 2); assert.equal(s.total, 4); assert.equal(s.unit, 'day')
})
t('daily: 30-day rate excludes undone today, counts from created', () => {
  const h = mk({ type: 'daily' }, ['2026-12-03', '2026-12-04', '2026-12-05'], '2026-12-01')
  assert.equal(habitStats(h, doneOf(h), opts).rate, 60) // 3 of Dec 1-5
})

// ---- specific weekdays (Mon/Wed/Fri = 1,3,5) ----
const MWF = { type: 'days', days: [1, 3, 5] }
t('days: unscheduled days do not break the streak', () => {
  // Mon 23 Nov, Wed 25, Fri 27, Mon 30, Wed 2 Dec, Fri 4 Dec
  const h = mk(MWF, ['2026-11-23', '2026-11-25', '2026-11-27', '2026-11-30', '2026-12-02', '2026-12-04'])
  assert.equal(habitStreak(h, doneOf(h), opts), 6)
})
t('days: missing a scheduled day breaks it; extra ticks on off days do not count', () => {
  const h = mk(MWF, ['2026-11-30', '2026-12-04', '2026-12-05']) // Wed 2 Dec missed, Sat 5 extra
  assert.equal(habitStreak(h, doneOf(h), opts), 1)
  const s = habitStats(h, doneOf(h), opts)
  assert.equal(s.total, 3); assert.equal(s.best, 1)
})
t('days: isDue follows the weekdays', () => {
  const h = mk(MWF, [])
  assert.equal(isDue(h, '2026-12-07', doneOf(h), opts), true)  // Mon
  assert.equal(isDue(h, '2026-12-06', doneOf(h), opts), false) // Sun
})
t('days: best weekday', () => {
  const h = mk(MWF, ['2026-11-23', '2026-11-30', '2026-12-02'])
  assert.equal(habitStats(h, doneOf(h), opts).bestWeekday, 1) // Monday
})

// ---- N times per week ----
const W3 = { type: 'weekly', count: 3 }
t('weekly: consecutive weeks meeting the target; current unfinished week does not break', () => {
  // weeks (Mon start): Nov 16-22, Nov 23-29 met; current week Nov 30-Dec 6 only 1
  const h = mk(W3, ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-29', '2026-12-01'])
  assert.equal(habitStreak(h, doneOf(h), { ...opts, today: '2026-12-01' }), 2)
  const s = habitStats(h, doneOf(h), { ...opts, today: '2026-12-01' })
  assert.equal(s.unit, 'week'); assert.equal(s.best, 2)
})
t('weekly: current week counts once met', () => {
  const h = mk(W3, ['2026-11-23', '2026-11-24', '2026-11-29', '2026-12-01', '2026-12-02', '2026-12-03'])
  assert.equal(habitStreak(h, doneOf(h), opts), 2)
})
t('weekly: a missed week breaks', () => {
  const h = mk(W3, ['2026-11-09', '2026-11-10', '2026-11-11', '2026-12-01', '2026-12-02', '2026-12-03'])
  assert.equal(habitStreak(h, doneOf(h), opts), 1)
})
t('weekly: week start setting matters (Sunday start)', () => {
  // Sun-start week Nov 29-Dec 5 has Nov 29, Dec 1, Dec 2 = 3; Mon-start week Nov 30-Dec 6 has only 2
  const h = mk(W3, ['2026-11-29', '2026-12-01', '2026-12-02'])
  assert.equal(habitStreak(h, doneOf(h), { today: '2026-12-05', weekStart: 0 }), 1)
  assert.equal(habitStreak(h, doneOf(h), { today: '2026-12-05', weekStart: 1 }), 0)
})
t('weekly: due until target met, progress', () => {
  const h = mk({ type: 'weekly', count: 2 }, ['2026-11-30'])
  assert.equal(isDue(h, today, doneOf(h), opts), true)
  h.done['2026-12-01'] = true
  assert.equal(isDue(h, today, doneOf(h), opts), false)
  assert.equal(isDue(h, '2026-12-01', doneOf(h), opts), true) // stays due on a day it was done
  assert.deepEqual(weekProgress(h, doneOf(h), opts), { done: 2, count: 2 })
})

// ---- all-done transition ----
t('allDueDone ignores habits not due today', () => {
  const a = mk({ type: 'daily' }, [today]), b = mk(MWF, [])
  const done = (h, k) => !!h.done[k]
  assert.equal(allDueDone([a, b], done, today, opts), true)
  const c = mk({ type: 'daily' }, [])
  assert.equal(allDueDone([a, b, c], done, today, opts), false)
  assert.equal(allDueDone([b], done, today, opts), false) // nothing due = nothing to celebrate
})

// ---- rest days (h.skip) ----
const rest = (h, ...keys) => { h.skip = { ...(h.skip || {}), ...Object.fromEntries(keys.map(k => [k, true])) }; return h }
t('isSkipped', () => {
  const h = rest(mk({ type: 'daily' }, []), '2026-12-03')
  assert.equal(isSkipped(h, '2026-12-03'), true)
  assert.equal(isSkipped(h, '2026-12-04'), false)
  assert.equal(isSkipped(mk({ type: 'daily' }, []), '2026-12-03'), false) // no field
  assert.equal(isSkipped(null, '2026-12-03'), false)
})
t('rest: daily skip bridges the streak (done Mon, rest Tue, done Wed = 2)', () => {
  const h = rest(mk({ type: 'daily' }, ['2026-11-30', '2026-12-02'], '2026-11-30'), '2026-12-01')
  const o = { today: '2026-12-02', weekStart: 1 }
  assert.equal(habitStreak(h, doneOf(h), o), 2)
  assert.equal(habitStats(h, doneOf(h), o).best, 2)
  delete h.skip // same history without the rest day breaks
  assert.equal(habitStreak(h, doneOf(h), o), 1)
})
t('rest: days-schedule skip on a scheduled day keeps the streak', () => {
  const h = rest(mk(MWF, ['2026-11-30', '2026-12-04']), '2026-12-02') // Mon done, Wed rest, Fri done
  assert.equal(habitStreak(h, doneOf(h), opts), 2)
  assert.equal(habitStats(h, doneOf(h), opts).best, 2)
})
t('rest: a day both done and skipped counts as done', () => {
  const h = rest(mk({ type: 'daily' }, ['2026-12-04', '2026-12-05']), '2026-12-05')
  assert.equal(habitStreak(h, doneOf(h), opts), 2)
})
t('rest: 30-day rate leaves rested days out of the due count', () => {
  const h = rest(mk({ type: 'daily' }, ['2026-12-03', '2026-12-04', '2026-12-05'], '2026-12-01'), '2026-12-01', '2026-12-02')
  assert.equal(habitStats(h, doneOf(h), opts).rate, 100) // 3 of 3 due
})
t('rest: weekly week with a rest day neither breaks nor adds', () => {
  // Nov 16-22 met, Nov 23-29 only 1 + a rest day, current week Nov 30-Dec 6 met
  const h = rest(mk(W3, ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-24', '2026-12-01', '2026-12-02', '2026-12-03']), '2026-11-25')
  assert.equal(weekHasSkip(h, '2026-11-27', 1), true)
  assert.equal(weekHasSkip(h, '2026-12-01', 1), false)
  assert.equal(habitStreak(h, doneOf(h), opts), 2)
  assert.equal(habitStats(h, doneOf(h), opts).best, 2)
  delete h.skip
  assert.equal(habitStreak(h, doneOf(h), opts), 1)
  assert.equal(habitStats(h, doneOf(h), opts).best, 1)
})
t('rest: weekly rest day that was also done (auto-tracked) does not make a missed week neutral', () => {
  // Nov 23-29: 1 done + Nov 25 both skipped and done -> 2 of 3, missed; must break
  const h = rest(mk(W3, ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-24', '2026-11-25', '2026-12-01', '2026-12-02', '2026-12-03']), '2026-11-25')
  assert.equal(weekHasSkip(h, '2026-11-27', 1), true)
  assert.equal(weekHasSkip(h, '2026-11-27', 1, doneOf(h)), false)
  assert.equal(habitStreak(h, doneOf(h), opts), 1)
  assert.equal(habitStats(h, doneOf(h), opts).best, 1)
})
t('rest: weekly rate leaves rested days out of the expected count', () => {
  // created Nov 30 (Mon); Nov 30-Dec 5 = 6 days (today undone excluded); 2 rested -> 4 days -> 3*4/7 expected
  const h = rest(mk(W3, ['2026-12-01'], '2026-11-30'), '2026-12-04', '2026-12-05')
  assert.equal(habitStats(h, doneOf(h), opts).rate, Math.round(100 * 1 / (3 * 4 / 7)))
})
t('rest: isDue is false on a rested day, true when also done', () => {
  const h = rest(mk({ type: 'daily' }, []), today)
  assert.equal(isDue(h, today, doneOf(h), opts), false)
  assert.equal(isDue(h, today, undefined, opts), false)
  h.done[today] = true
  assert.equal(isDue(h, today, doneOf(h), opts), true)
  const m = rest(mk(MWF, []), '2026-12-07') // Mon, scheduled
  assert.equal(isDue(m, '2026-12-07', doneOf(m), opts), false)
  const w = rest(mk(W3, []), today)
  assert.equal(isDue(w, today, doneOf(w), opts), false)
  assert.equal(isDue(w, '2026-12-05', doneOf(w), opts), true) // other days of the week still due
})
t('rest: allDueDone ignores a rested habit', () => {
  const a = mk({ type: 'daily' }, [today]), b = rest(mk({ type: 'daily' }, []), today)
  const done = (h, k) => !!h.done[k]
  assert.equal(allDueDone([a, b], done, today, opts), true)
  assert.equal(allDueDone([b], done, today, opts), false) // only a rested habit = nothing to celebrate
  delete b.skip
  assert.equal(allDueDone([a, b], done, today, opts), false)
})

console.log(`\n${n} tests passed`)
