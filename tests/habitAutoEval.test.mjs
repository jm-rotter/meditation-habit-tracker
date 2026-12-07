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
const hr = h => { const a = Array(24).fill(0); for (const [i, v] of Object.entries(h)) a[i] = v; return a }
const PREV = '2026-12-04', NOW = at(12, 0)
const c2 = {
  now: NOW,
  phoneDays: {
    [PREV]: { available: true, hourly: hr({ 9: 30 * 60000, 21: 20 * 60000, 22: 2 * 60000 }), apps: { 'com.instagram.android': { ms: 25 * 60000 } } },
    [D]: { available: true, hourly: hr({ 9: 5 * 60000 }), apps: { 'com.instagram.android': { ms: 5 * 60000 } } },
  },
}
t('limit done on a past day under the app minutes', () => {
  assert.equal(autoDone({ auto: 'limit', autoApp: 'com.instagram.android', autoMin: 30 }, c2, PREV), true)
  assert.equal(autoDone({ auto: 'limit', autoApp: 'com.instagram.android', autoMin: 20 }, c2, PREV), false)
})
t('limit counts an unused app as under', () => assert.equal(autoDone({ auto: 'limit', autoApp: 'com.none', autoMin: 30 }, c2, PREV), true))
t('limit is not judged today before 9 pm, nor on days without data', () => {
  assert.equal(autoDone({ auto: 'limit', autoApp: 'com.instagram.android', autoMin: 30 }, c2, D), false)
  assert.equal(autoDone({ auto: 'limit', autoApp: 'com.instagram.android', autoMin: 30 }, { ...c2, now: at(21, 30) }, D), true)
  assert.equal(autoDone({ auto: 'limit', autoApp: 'com.instagram.android', autoMin: 30 }, c2, '2026-11-01'), false)
})
t('off: phone-free from a time counts use in the hours after it', () => {
  assert.equal(autoDone({ auto: 'off', autoTime: '22:00' }, c2, PREV), true) // 2 min after 10 pm is under 5
  assert.equal(autoDone({ auto: 'off', autoTime: '21:00' }, c2, PREV), false)
})
t('off is only judged once the day is over', () => {
  assert.equal(autoDone({ auto: 'off', autoTime: '22:00' }, c2, D), false)
  assert.equal(autoDone({ auto: 'off', autoTime: 'x' }, c2, PREV), false)
  assert.equal(autoDone({ auto: 'off', autoTime: '22:00' }, { phoneDays: { [PREV]: { available: true } }, now: NOW }, PREV), false)
})
// ---- steps (feature: q-steps-auto) ----
const walk = (o = {}) => ({ auto: 'steps', autoSteps: 6000, ...o })
t('steps type is labelled Walk', () => assert.deepEqual(AUTO_TYPES.steps, { label: 'Walk', hint: 'Done when you walk your target steps' }))
t('steps met at or over the target', () => { assert.equal(autoDone(walk(), { steps: { [D]: 6000 } }, D), true); assert.equal(autoDone(walk(), { steps: { [D]: 9100 } }, D), true) })
t('steps not met under the target', () => assert.equal(autoDone(walk({ autoSteps: 8000 }), { steps: { [D]: 7999 } }, D), false))
t('steps with no data or a null day is not done', () => {
  assert.equal(autoDone(walk(), { steps: {} }, D), false); assert.equal(autoDone(walk(), { steps: { [D]: null } }, D), false); assert.equal(autoDone(walk(), {}, D), false)
})
t('steps target defaults to 6000', () => { assert.equal(autoDone(walk({ autoSteps: null }), { steps: { [D]: 5999 } }, D), false); assert.equal(autoDone(walk({ autoSteps: null }), { steps: { [D]: 6000 } }, D), true) })
console.log(`${n} passed`)
