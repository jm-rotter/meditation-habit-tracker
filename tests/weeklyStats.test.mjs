import assert from 'node:assert/strict'
import { bestDay, habitWeek, topHabit } from '../src/weeklyStats.js'

// 2026-12-06 is a Sunday; the window is Mon 30 Nov .. Sun 6 Dec.
const today = '2026-12-06'
const keys = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']
const opts = { today, weekStart: 1 }
const mk = (id, schedule, ticks, created = '2026-10-01') => ({ id, name: id, icon: '•', color: '#fff', created, schedule, done: Object.fromEntries(ticks.map(k => [k, true])) })
const done = (h, k) => !!h.done[k]
const states = p => p.days.map(x => x.state).join(' ')
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('zero habits: rate is null', () => {
  assert.deepEqual(habitWeek([], done, keys, opts), { rate: null, perHabit: [] })
  assert.equal(habitWeek(undefined, done, keys, opts).rate, null)
})
t('daily: every day done is 100%, today counts once done', () => {
  const r = habitWeek([mk('a', { type: 'daily' }, keys)], done, keys, opts)
  assert.equal(r.rate, 1); assert.equal(r.perHabit[0].due, 7); assert.equal(r.perHabit[0].done, 7)
})
t('daily: undone today is not due yet; misses lower the rate', () => {
  const h = mk('a', undefined, ['2026-11-30', '2026-12-01', '2026-12-02']); delete h.schedule
  const p = habitWeek([h], done, keys, opts).perHabit[0]
  assert.equal(p.due, 6); assert.equal(p.done, 3)
  assert.equal(states(p), 'done done done missed missed missed future')
})
t('specific days: Mon/Wed/Fri all done is 100%, not 3/7', () => {
  const r = habitWeek([mk('r', { type: 'days', days: [1, 3, 5] }, ['2026-11-30', '2026-12-02', '2026-12-04'])], done, keys, opts)
  assert.equal(r.rate, 1); assert.equal(r.perHabit[0].due, 3)
  assert.equal(states(r.perHabit[0]), 'done off done off done off off')
})
t('specific days: an extra tick on an off day does not count', () => {
  const p = habitWeek([mk('r', { type: 'days', days: [1, 3, 5] }, ['2026-11-30', '2026-12-05'])], done, keys, opts).perHabit[0]
  assert.equal(p.done, 1); assert.equal(p.due, 3); assert.equal(p.days[5].state, 'off')
})
t('weekly count: 3x a week done 3 times is 100% with due=3', () => {
  const r = habitWeek([mk('w', { type: 'weekly', count: 3 }, ['2026-11-30', '2026-12-02', '2026-12-05'])], done, keys, opts)
  assert.equal(r.rate, 1); assert.equal(r.perHabit[0].due, 3); assert.equal(r.perHabit[0].done, 3)
  assert.ok(!states(r.perHabit[0]).includes('missed'))
})
t('weekly count: done more than the target is capped at due', () => {
  const p = habitWeek([mk('w', { type: 'weekly', count: 2 }, keys)], done, keys, opts).perHabit[0]
  assert.equal(p.due, 2); assert.equal(p.done, 2)
})
t('weekly count: short of the target shows misses', () => {
  const p = habitWeek([mk('w', { type: 'weekly', count: 3 }, ['2026-12-01'])], done, keys, opts).perHabit[0]
  assert.equal(p.due, 3); assert.equal(p.done, 1); assert.ok(states(p).includes('missed'))
})
t('created mid-week: earlier days are off and not due', () => {
  const p = habitWeek([mk('m', { type: 'daily' }, ['2026-12-03', '2026-12-04'], '2026-12-03')], done, keys, opts).perHabit[0]
  assert.equal(states(p), 'off off off done done missed future')
  assert.equal(p.due, 3); assert.equal(p.done, 2)
})
t('weekly count created mid-week: due is limited by eligible days elapsed', () => {
  const p = habitWeek([mk('w', { type: 'weekly', count: 5 }, ['2026-12-05'], '2026-12-05')], done, keys, opts).perHabit[0]
  assert.equal(p.due, 1); assert.equal(p.done, 1)
})
t('created today and not done: nothing due, rate null', () => {
  assert.equal(habitWeek([mk('n', { type: 'daily' }, [], today)], done, keys, opts).rate, null)
})
t('future days (window past today) are future', () => {
  const p = habitWeek([mk('a', { type: 'daily' }, ['2026-12-01'])], done, keys, { today: '2026-12-02' }).perHabit[0]
  assert.equal(states(p), 'missed done future future future future future')
  assert.equal(p.due, 2)
})
t('rest days (h.skip) are off and not due', () => {
  const h = mk('s', { type: 'daily' }, keys.slice(0, 6).filter(k => k !== '2026-12-02')); h.skip = { '2026-12-02': true }
  const p = habitWeek([h], done, keys, opts).perHabit[0]
  assert.equal(p.days[2].state, 'off'); assert.equal(p.due, 5); assert.equal(p.done, 5)
})
t('rate pools due days across habits; topHabit picks the most consistent', () => {
  const r = habitWeek([
    mk('daily', { type: 'daily' }, ['2026-11-30', '2026-12-01', '2026-12-02']), // 3/6
    mk('mwf', { type: 'days', days: [1, 3, 5] }, ['2026-11-30', '2026-12-02', '2026-12-04']), // 3/3
  ], done, keys, opts)
  assert.equal(r.rate, 6 / 9)
  assert.equal(topHabit(r.perHabit).id, 'mwf')
  assert.equal(topHabit([]), null)
  assert.equal(topHabit([{ id: 'x', done: 0, due: 0 }]), null)
})
t('weekly count: dots show only as many misses as the shortfall', () => {
  const p = habitWeek([mk('w', { type: 'weekly', count: 3 }, [])], done, keys, opts).perHabit[0]
  assert.equal(p.due, 3); assert.equal(p.done, 0)
  assert.equal(p.days.filter(x => x.state === 'missed').length, 3)
  assert.equal(states(p), 'off off off missed missed missed future')
  const q = habitWeek([mk('w', { type: 'weekly', count: 3 }, ['2026-12-01'])], done, keys, opts).perHabit[0]
  assert.equal(q.days.filter(x => x.state === 'missed').length, 2)
})
t('topHabit: nobody at 0 kept gets the tag', () => {
  const r = habitWeek([mk('a', { type: 'daily' }, []), mk('b', { type: 'daily' }, [])], done, keys, opts)
  assert.equal(topHabit(r.perHabit), null)
})
t('topHabit: prefers habits due 3+ days over a 2/2 low-target habit', () => {
  const r = habitWeek([
    mk('daily', { type: 'daily' }, keys.slice(0, 5)), // 5/6
    mk('twice', { type: 'weekly', count: 2 }, ['2026-12-01', '2026-12-03']), // 2/2
  ], done, keys, opts)
  assert.equal(topHabit(r.perHabit).id, 'daily')
  assert.equal(topHabit([r.perHabit[1]]).id, 'twice')
})
t('auto-tracked habits: done predicate is used, not h.done', () => {
  const h = { id: 'auto', name: 'Meditate', created: '2026-10-01', done: {} }
  const r = habitWeek([h], (_, k) => k <= '2026-12-05', keys, opts)
  assert.equal(r.rate, 1)
})
t('topHabit is null when the best habit has a 0 rate', () => {
  assert.equal(topHabit([{ id: 'a', due: 5, done: 0 }, { id: 'b', due: 3, done: 0 }]), null)
  assert.equal(topHabit([{ id: 'a', due: 5, done: 2 }]).id, 'a')
})
t('paused days are off, not missed, and stay out of the rate', () => {
  const h = { ...mk('p', { type: 'daily' }, ['2026-11-30']), pausedFrom: '2026-12-01', pausedUntil: '2026-12-06' }
  const p = habitWeek([h], done, keys, opts).perHabit[0]
  assert.equal(states(p), 'done off off off off off off')
  assert.equal(p.due, 1)
})
t('habit with no pause fields still counts misses', () => {
  const p = habitWeek([mk('q', { type: 'daily' }, [])], done, keys, opts).perHabit[0]
  assert.equal(p.due, 6)
})
t('bestDay: the day with the most meditation + focus minutes', () => {
  assert.equal(bestDay(keys, { '2026-12-01': 10, '2026-12-03': 5 }, { '2026-12-03': 20 }), '2026-12-03')
})
t('bestDay: ties go to the earlier day', () => {
  assert.equal(bestDay(keys, { '2026-12-01': 10, '2026-12-04': 10 }, {}), '2026-12-01')
})
t('bestDay: null when nothing was logged', () => {
  assert.equal(bestDay(keys, {}, {}), null)
  assert.equal(bestDay(keys, { '2026-11-01': 30 }, undefined), null)
})
console.log(`# ${n} passed`)
