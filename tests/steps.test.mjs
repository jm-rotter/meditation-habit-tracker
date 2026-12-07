import assert from 'node:assert/strict'
import { dailySteps, mergeSamples } from '../src/steps.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()
const S = (d, h, total, m = 0) => ({ ts: at(d, h, m), total })

t('two readings on one day -> the difference', () => assert.deepEqual(dailySteps([S(5, 8, 1000), S(5, 20, 7500)]), { '2026-12-05': 6500 }))
t('order does not matter', () => assert.deepEqual(dailySteps([S(5, 20, 7500), S(5, 12, 3000), S(5, 8, 1000)]), { '2026-12-05': 6500 }))
t('one reading on a day -> null', () => assert.deepEqual(dailySteps([S(5, 8, 1000)]), { '2026-12-05': null }))
t('a lone reading after a gap of days -> null for both ends', () => {
  const r = dailySteps([S(1, 9, 100), S(5, 9, 40000)])
  assert.equal(r['2026-12-01'], null); assert.equal(r['2026-12-05'], null); assert.equal(r['2026-12-03'], undefined)
})
t('reboot: the counter drops, so the new total counts from zero', () => {
  assert.deepEqual(dailySteps([S(5, 8, 5000), S(5, 12, 300), S(5, 14, 800)]), { '2026-12-05': 800 })
  assert.deepEqual(dailySteps([S(5, 8, 5000), S(5, 9, 6000), S(5, 12, 0), S(5, 18, 2500)]), { '2026-12-05': 3500 })
})
t('a gap across midnight is split by time', () => {
  // 22:00 -> 02:00: 4000 steps over 4 hours, half each side
  const r = dailySteps([S(4, 20, 900), S(4, 22, 1000), S(5, 2, 5000)])
  assert.deepEqual(r, { '2026-12-04': 2100, '2026-12-05': 2000 })
})
t('the evening reading starts the next day', () => {
  const r = dailySteps([S(4, 8, 0), S(4, 23, 8000, 50), S(5, 9, 8600), S(5, 23, 15000, 50)])
  assert.equal(r['2026-12-05'], 15000 - 8000 - Math.round(600 * 10 / 550)) // 10 of 550 min of the morning gap belong to the 4th
  assert.ok(r['2026-12-04'] > 8000)
})
t('junk in, nothing out', () => {
  assert.deepEqual(dailySteps(undefined), {}); assert.deepEqual(dailySteps(null), {})
  assert.deepEqual(dailySteps([null, { ts: 0, total: 5 }, { ts: at(5, 8), total: -1 }]), {})
})
t('mergeSamples adds new readings in order, keeps identity when nothing is new', () => {
  const a = [S(5, 8, 1), S(5, 9, 2)]
  assert.equal(mergeSamples(a, [S(5, 8, 1)]), a)
  assert.equal(mergeSamples(a, undefined), a)
  assert.deepEqual(mergeSamples(a, [S(5, 10, 3), S(5, 7, 0)]).map(s => s.total), [0, 1, 2, 3])
  assert.deepEqual(mergeSamples(undefined, [S(5, 8, 1)]), [S(5, 8, 1)])
  assert.equal(mergeSamples(a, [S(5, 10, 3), S(5, 11, 4)], 3).length, 3)
})
console.log(`${n} passed`)
