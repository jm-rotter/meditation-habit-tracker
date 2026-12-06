import assert from 'node:assert/strict'
import { autoDone } from '../src/habitAutoEval.js'
import { AUTO_TYPES } from '../src/habitAuto.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const D = '2026-12-05'
const at = (h, m) => new Date(2026, 11, 5, h, m).getTime()
const ctx = {
  phoneDays: { [D]: { available: true, firstOn: at(6, 40), apps: { 'com.kindle': { ms: 21 * 60000 }, 'com.x': { ms: 5 * 60000 } } } },
  sleep: { [D]: { ms: 7.5 * 3600000 } },
}
const app = (o = {}) => ({ auto: 'app', autoApp: 'com.kindle', autoMin: 20, ...o })

t('AUTO_TYPES has app, sleep, wake with hints', () => {
  for (const k of ['app', 'sleep', 'wake']) assert.ok(AUTO_TYPES[k].label && AUTO_TYPES[k].hint)
})
t('app habit done when minutes reach target', () => assert.equal(autoDone(app(), ctx, D), true))
t('app habit not done below target', () => assert.equal(autoDone(app({ autoMin: 30 }), ctx, D), false))
t('app habit exactly at target counts', () => assert.equal(autoDone(app({ autoMin: 21 }), ctx, D), true))
t('app habit missing app/day/pkg is false', () => {
  assert.equal(autoDone(app({ autoApp: 'nope' }), ctx, D), false)
  assert.equal(autoDone(app(), ctx, '2026-01-01'), false)
  assert.equal(autoDone(app({ autoApp: undefined }), ctx, D), false)
})
t('app habit without autoMin defaults to 1 minute', () => assert.equal(autoDone(app({ autoMin: undefined }), ctx, D), true))
t('sleep done when hours reached', () => {
  assert.equal(autoDone({ auto: 'sleep', autoHours: 7 }, ctx, D), true)
  assert.equal(autoDone({ auto: 'sleep', autoHours: 8 }, ctx, D), false)
})
t('sleep missing data is false', () => {
  assert.equal(autoDone({ auto: 'sleep', autoHours: 7 }, { phoneDays: {}, sleep: {} }, D), false)
  assert.equal(autoDone({ auto: 'sleep', autoHours: 7 }, {}, D), false)
})
t('wake done when first pickup is before time', () => {
  assert.equal(autoDone({ auto: 'wake', autoTime: '07:00' }, ctx, D), true)
  assert.equal(autoDone({ auto: 'wake', autoTime: '06:30' }, ctx, D), false)
  assert.equal(autoDone({ auto: 'wake', autoTime: '06:40' }, ctx, D), false)
})
t('wake missing firstOn or time is false', () => {
  const c = { phoneDays: { [D]: { firstOn: -1 } } }
  assert.equal(autoDone({ auto: 'wake', autoTime: '07:00' }, c, D), false)
  assert.equal(autoDone({ auto: 'wake' }, ctx, D), false)
  assert.equal(autoDone({ auto: 'wake', autoTime: 'zz' }, ctx, D), false)
})
t('other auto types and bad input never throw, return false', () => {
  assert.equal(autoDone({ auto: 'mood' }, ctx, D), false)
  assert.equal(autoDone({}, ctx, D), false)
  assert.equal(autoDone(null, null, D), false)
})
console.log(`${n} passed`)
