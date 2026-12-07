import assert from 'node:assert/strict'
import { dailySteps, keepSteps, mergeSamples, stepHistory } from '../src/steps.js'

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
})
t('keepSteps trims to the newest readings and saves the finished days they covered', () => {
  const a = [S(1, 8, 0), S(1, 20, 5000), S(2, 8, 5000), S(2, 20, 9000), S(3, 8, 9000), S(3, 20, 9500)]
  const same = keepSteps(a, {}, 10)
  assert.equal(same.steps, a)
  const r = keepSteps(a, { '2026-11-30': 7000 }, 3)
  assert.deepEqual(r.steps, a.slice(-3))
  assert.deepEqual(r.stepDays, { '2026-11-30': 7000, '2026-12-01': 5000, '2026-12-02': 4000 })
  assert.deepEqual(stepHistory({ steps: r.steps, stepDays: r.stepDays }), { '2026-11-30': 7000, '2026-12-01': 5000, '2026-12-02': 4000, '2026-12-03': 500 })
  // a saved day is final: trimming again (fewer readings left for that day) does not change it
  assert.equal(keepSteps(r.steps, r.stepDays, 1).stepDays['2026-12-02'], 4000)
})
t('45 days of 30 opens plus the 23:50 alarm: no walking day is lost or shrinks', () => {
  let phone = { steps: [], stepDays: {} }
  const total = (d, h) => 8000 * (d - 1) + Math.round(8000 * Math.min(1, Math.max(0, (h - 8) / 14)))
  for (let d = 1; d <= 45; d++) {
    const day = []
    for (let i = 0; i < 30; i++) { const h = 7 + i * 0.5; day.push({ ts: new Date(2026, 9, d, 0, h * 60).getTime(), total: total(d, h) }) }
    day.push({ ts: new Date(2026, 9, d, 23, 50).getTime(), total: total(d, 24) })
    for (const s of day) {
      const k = keepSteps(mergeSamples(phone.steps, [s]), phone.stepDays)
      phone = { steps: k.steps, stepDays: k.stepDays }
    }
  }
  assert.equal(phone.steps.length, 1000)
  const h = stepHistory(phone)
  for (let d = 1; d <= 45; d++) assert.equal(h[`2026-${d > 31 ? 11 : 10}-${String(d > 31 ? d - 31 : d).padStart(2, '0')}`], 8000, `day ${d}`)
})
console.log(`${n} passed`)
