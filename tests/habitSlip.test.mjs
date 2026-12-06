import assert from 'node:assert/strict'
import { habitSlip, pausedHabit } from '../src/habitSlip.js'
import { isSkipped, isDue } from '../src/habitStats.js'

const today = '2026-12-06' // Sunday
const mk = (o = {}) => ({ id: 'a', name: 'Reading', created: '2026-10-01', schedule: { type: 'daily' }, done: {}, ...o })
const run = (hs, opts) => habitSlip(hs, (h, k) => !!h.done[k], today, opts)
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('3 missed daily days since last tick', () => {
  const h = mk({ done: { '2026-12-02': true } }) // missed Dec 3,4,5
  assert.deepEqual(run([h]), [{ id: 'a', missed: 3 }])
})
t('2 misses is not slipping', () => assert.deepEqual(run([mk({ done: { '2026-12-03': true } })]), []))
t('today does not count as a miss', () => assert.deepEqual(run([mk({ done: { '2026-12-03': true } })]).length, 0))
t('rest days are not misses', () => {
  const h = mk({ done: { '2026-12-02': true }, skip: { '2026-12-04': true } })
  assert.deepEqual(run([h]), [])
})
t('unscheduled days are not misses', () => {
  const h = mk({ schedule: { type: 'days', days: [1, 3] }, done: { '2026-11-25': true } }) // Mon Nov30, Wed Dec2 missed
  assert.deepEqual(run([h]), [])
  const h2 = mk({ schedule: { type: 'days', days: [1, 3] }, done: { '2026-11-22': true } }) // Nov23,25,30,Dec2 =4
  assert.equal(run([h2])[0].missed, 4)
})
t('days before creation are not misses', () => assert.deepEqual(run([mk({ created: '2026-12-04' })]), []))
t('paused habits are hidden and pause days are not misses', () => {
  assert.deepEqual(run([mk({ pausedFrom: '2026-12-03', pausedUntil: '2026-12-10' })]), [])
  const h = mk({ pausedFrom: '2026-11-01', pausedUntil: '2026-12-05', done: { '2026-11-01': true } })
  assert.equal(isSkipped(h, '2026-12-01'), true); assert.equal(isDue(h, '2026-12-01'), false)
  assert.equal(isSkipped(h, '2026-12-06'), false)
})
t('dismissed for 7 days then returns', () => {
  const h = mk({ slipDismissed: '2026-12-01' })
  assert.deepEqual(run([h]), [])
  assert.equal(run([mk({ slipDismissed: '2026-11-29' })]).length, 1)
})
t('weekly habits and empty input ignored', () => {
  assert.deepEqual(run([mk({ schedule: { type: 'weekly', count: 3 } })]), [])
  assert.deepEqual(run([]), []); assert.deepEqual(habitSlip(undefined, () => false, today), [])
})
t('sorted by most missed', () => {
  const r = run([mk({ id: 'a', done: { '2026-12-02': true } }), mk({ id: 'b', done: { '2026-11-30': true } })])
  assert.deepEqual(r.map(x => x.id), ['b', 'a'])
})
t('a habit paused through today never slips', () => {
  assert.deepEqual(run([mk({ pausedFrom: '2026-12-01', pausedUntil: '2026-12-06' })]), [])
  assert.deepEqual(run([mk({ pausedFrom: '2026-12-01', pausedUntil: '2026-12-10' })]), [])
})
t('pausedHabit finds a habit paused today or later, ignores old data', () => {
  assert.equal(pausedHabit([mk({ pausedUntil: '2026-12-10' })], today).id, 'a')
  assert.equal(pausedHabit([mk({ pausedUntil: '2026-12-05' }), mk({ id: 'b' })], today), null)
})
console.log(n, 'tests')
