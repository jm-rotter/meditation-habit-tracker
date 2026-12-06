import assert from 'node:assert/strict'
import { usualWake, usualBed, briefTime, quietWindow } from '../src/notifyTimes.js'
const t = (name, fn) => { try { fn(); console.log('ok', name) } catch (e) { console.error('FAIL', name, e.message); process.exitCode = 1 } }
const now = new Date(2026, 11, 20, 12, 0)
const k = d => `2026-12-${String(d).padStart(2, '0')}`
const nap = (d, wh, wm, bh, bm) => ({ wake: new Date(2026, 11, d, wh, wm).getTime(), bed: new Date(2026, 11, d - 1, bh, bm).getTime(), ms: 7 * 36e5 })
const on = (d, h, m) => ({ firstOn: new Date(2026, 11, d, h, m).getTime() })

t('empty data: null everywhere, defaults for the derived times', () => {
  assert.equal(usualWake({ now }), null)
  assert.equal(usualBed({ now }), null)
  assert.equal(briefTime({ now }), '07:30')
  assert.deepEqual(quietWindow({ now }), { from: '22:30', to: '07:00' })
})
t('3 nights: median wake', () => {
  const sleep = { [k(18)]: nap(18, 6, 30, 23, 0), [k(19)]: nap(19, 7, 0, 23, 0), [k(20)]: nap(20, 8, 0, 23, 30) }
  assert.equal(usualWake({ sleep, now }), '07:00')
  assert.equal(briefTime({ sleep, now }), '07:10')
  assert.deepEqual(quietWindow({ sleep, now }), { from: '22:30', to: '07:00' })
})
t('phone firstOn fills nights without a sleep log, ignoring after 11:00', () => {
  const sleep = { [k(19)]: nap(19, 7, 0, 23, 0) }
  const phoneDays = { [k(18)]: on(18, 6, 0), [k(17)]: on(17, 12, 30), [k(20)]: on(20, 8, 0), [k(19)]: on(19, 5, 0) }
  assert.equal(usualWake({ sleep, phoneDays, now }), '07:00') // 06:00, 07:00 (sleep wins over 05:00), 08:00
})
t('only the last 14 nights count', () => {
  const sleep = { [k(1)]: nap(1, 4, 0, 22, 0), [k(2)]: nap(2, 4, 0, 22, 0), [k(19)]: nap(19, 7, 0, 23, 0) }
  assert.equal(usualWake({ sleep, now }), '07:00')
})
t('quiet window: bed minus 30 min (after midnight aware) to wake', () => {
  const sleep = { [k(19)]: nap(19, 8, 0, 0, 30), [k(20)]: nap(20, 8, 0, 0, 30) }
  assert.deepEqual(quietWindow({ sleep, now }), { from: '00:00', to: '08:00' })
  const early = { [k(19)]: nap(19, 6, 0, 21, 45) }
  assert.deepEqual(quietWindow({ sleep: early, now }), { from: '21:15', to: '06:00' })
})
t('wake only, no bed: from default', () => {
  assert.deepEqual(quietWindow({ phoneDays: { [k(19)]: on(19, 6, 30) }, now }), { from: '22:30', to: '06:30' })
})
