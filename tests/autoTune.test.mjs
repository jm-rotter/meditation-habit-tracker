import assert from 'node:assert/strict'
import { pickAutoTune, revertTune } from '../src/autoTune.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const now = new Date('2026-12-07T10:00:00').getTime()
const focus50 = { id: 'focus-long', icon: '🎯', title: 'Try 50-minute focus rounds', apply: { settings: { focusLen: 50 } }, undo: { settings: { focusLen: 25 } } }
const fake = () => {
  const d = { settings: { focusLen: 25 }, habits: [{ id: 'h', schedule: { type: 'daily' } }], undone: [] }
  d.updateSettings = p => Object.assign(d.settings, p)
  d.updateHabit = (id, p) => Object.assign(d.habits.find(h => h.id === id), p)
  d.adaptMarkUndone = ts => d.undone.push(ts)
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
t('revertTune: Undo puts the setting back and marks that log entry undone', () => {
  const d = fake()
  d.updateSettings(focus50.apply.settings)
  revertTune(d, focus50, 123)
  assert.equal(d.settings.focusLen, 25); assert.deepEqual(d.undone, [123])
})
t('revertTune: Undo restores a habit schedule', () => {
  const d = fake()
  const p = { apply: { habit: 'h', patch: { schedule: { type: 'weekly', count: 3 } } }, undo: { habit: 'h', patch: { schedule: { type: 'daily' } } } }
  d.updateHabit('h', p.apply.patch)
  revertTune(d, p, 9)
  assert.deepEqual(d.habits[0].schedule, { type: 'daily' })
})
console.log(`# ${n} passed`)
