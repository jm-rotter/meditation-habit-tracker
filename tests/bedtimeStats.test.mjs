import assert from 'node:assert/strict'
import { consistency } from '../src/bedtimeStats.js'
const t = (name, fn) => { try { fn(); console.log('ok', name) } catch (e) { console.error('FAIL', name, e.message); process.exitCode = 1 } }
const at = (h, m, day = 10) => ({ bed: new Date(2025, 0, day, h, m).getTime(), ms: 8 * 3600000 })

t('fewer than 4 nights returns null', () => assert.equal(consistency([at(23, 0), at(23, 0, 11), at(23, 0, 12)]), null))
t('steady bedtimes', () => {
  const r = consistency([at(23, 0), at(23, 10, 11), at(23, 20, 12), at(23, 10, 13)])
  assert.equal(r.typical, '23:10'); assert.equal(r.label, 'Steady'); assert.ok(r.spreadMin < 30)
})
t('handles times after midnight', () => {
  const r = consistency([at(23, 30), at(0, 30, 12), at(23, 45, 12), at(0, 15, 14)])
  assert.equal(r.typical, '00:00'); assert.ok(r.spreadMin < 40)
})
t('Varies under 60, Irregular otherwise', () => {
  assert.equal(consistency([at(22, 0), at(23, 0), at(22, 0), at(23, 0)]).label, 'Varies')
  assert.equal(consistency([at(21, 0), at(1, 0), at(21, 0), at(1, 0)]).label, 'Irregular')
})
t('accepts a map and skips entries without bed', () => {
  const m = { a: at(23, 0), b: at(23, 0), c: at(23, 0), d: { ms: 1 }, e: null }
  assert.equal(consistency(m), null)
})
