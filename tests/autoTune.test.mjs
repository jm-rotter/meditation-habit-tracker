import assert from 'node:assert/strict'
import { pickAutoTune, tunePrev } from '../src/autoTune.js'
import { undoEntry } from '../src/autoLog.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const now = new Date('2026-12-07T10:00:00').getTime()
const focus50 = { id: 'focus-long', icon: '🎯', title: 'Try 50-minute focus rounds', apply: { settings: { focusLen: 50 } } }
const fake = () => {
  const d = { settings: { focusLen: 25 }, habits: [{ id: 'h', schedule: { type: 'daily' } }] }
  d.updateSettings = p => Object.assign(d.settings, p)
  d.updateHabit = (id, p) => Object.assign(d.habits.find(h => h.id === id), p)
  return d
}

t('pickAutoTune: the first proposal when nothing was auto-tuned today', () => {
  assert.equal(pickAutoTune([focus50], [], now), focus50)
  assert.equal(pickAutoTune([focus50], [{ auto: true, ts: now - 864e5 }], now), focus50)
})
t('pickAutoTune: at most one automatic change per day', () => {
  assert.equal(pickAutoTune([focus50], [{ auto: true, ts: now - 3600e3 }], now), null)
})
t('pickAutoTune: null with no proposals', () => {
  assert.equal(pickAutoTune([], [], now), null)
})
t('tunePrev: Undo data puts a setting back, even after a restart', () => {
  const d = fake(), prev = JSON.parse(JSON.stringify(tunePrev(d, focus50)))
  d.updateSettings(focus50.apply.settings)
  undoEntry({ prev }, d)
  assert.equal(d.settings.focusLen, 25)
})
t('tunePrev: Undo data restores a habit schedule', () => {
  const d = fake()
  const p = { apply: { habit: 'h', patch: { schedule: { type: 'weekly', count: 3 } } } }
  const prev = tunePrev(d, p)
  d.updateHabit('h', p.apply.patch)
  undoEntry({ prev }, d)
  assert.deepEqual(d.habits[0].schedule, { type: 'daily' })
})
t('tunePrev: nothing for a habit that is gone', () => {
  assert.deepEqual(tunePrev(fake(), { apply: { habit: 'zz', patch: { remind: '08:00' } } }), [])
})
console.log(`# ${n} passed`)
