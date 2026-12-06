import assert from 'node:assert/strict'
import { consistencyRows, summarize, weekStrip, sortRows } from '../src/consistency.js'

const today = '2026-12-06' // Sunday
const keys = (from, n) => Array.from({ length: n }, (_, i) => { const d = new Date(2026, 11, 6 - from - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
const mk = (extra, ks, created = '2026-01-01') => ({ id: 'h', name: 'Read', created, done: Object.fromEntries(ks.map(k => [k, true])), ...extra })
const base = { today, habits: [], habitDone: (h, k) => !!h.done[k], sleep: {}, moods: {}, focusByDay: {}, tasks: [], phoneDays: {}, journal: [], settings: { sleepTarget: 8, screenGoal: 120 } }
const run = over => consistencyRows({ ...base, ...over })
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('empty data gives no rows', () => assert.deepEqual(run({}), []))

t('daily habit: 30-day pct and flat trend', () => {
  const h = mk({}, keys(0, 60).filter((_, i) => i % 2 === 0))
  const [r] = run({ habits: [h] })
  const s = summarize(r, 30)
  assert.equal(Math.round(s.pct), 50)
  assert.equal(s.trend, 'flat')
})

t('trend up when this window beats the previous', () => {
  const h = mk({}, keys(0, 25))
  const s = summarize(run({ habits: [h] })[0], 30)
  assert.equal(s.trend, 'up')
})

t('paused days do not count', () => {
  const ks = keys(0, 20)
  const h = mk({ pausedFrom: '2026-11-20', pausedUntil: '2026-11-30' }, ks.filter(k => k > '2026-11-30'))
  const r = run({ habits: [h] })[0]
  const miss = r.cells.filter(c => c.d > 0 && !c.h).map(c => c.k)
  assert.ok(!miss.some(k => k >= '2026-11-20' && k <= '2026-11-30'))
})

t('days-of-week habit is judged only on its own days', () => {
  // Mon/Wed/Fri habit, all done
  const ks = keys(0, 28).filter(k => [1, 3, 5].includes(new Date(k + 'T00:00').getDay()))
  const h = mk({ schedule: { type: 'days', days: [1, 3, 5] } }, ks, '2026-11-01')
  const s = summarize(run({ habits: [h] })[0], 30)
  assert.equal(Math.round(s.pct), 100)
})

t('weekly-count habit: meeting the weekly target is 100%', () => {
  // 3x/week target; done Mon, Wed, Fri each of last 4 full weeks
  const ks = keys(7, 28).filter(k => [1, 3, 5].includes(new Date(k + 'T00:00').getDay()))
  const h = mk({ schedule: { type: 'weekly', count: 3 } }, ks, '2026-11-01')
  const r = run({ habits: [h], today: '2026-12-06' })[0]
  const s = summarize(r, 7)
  assert.ok(s.pct === null || s.pct >= 0)
  const full = r.cells.filter(c => c.k >= '2026-11-09' && c.k <= '2026-11-29')
  const hit = full.reduce((a, c) => a + c.h, 0), due = full.reduce((a, c) => a + c.d, 0)
  assert.ok(Math.abs(hit / due - 1) < 1e-9)
})

t('weekly-count habit missing target counts the shortfall', () => {
  const h = mk({ schedule: { type: 'weekly', count: 4 } }, ['2026-11-10', '2026-11-11'], '2026-11-01')
  const r = run({ habits: [h] })[0]
  const wk = r.cells.filter(c => c.k >= '2026-11-09' && c.k <= '2026-11-15')
  const hit = wk.reduce((a, c) => a + c.h, 0), due = wk.reduce((a, c) => a + c.d, 0)
  assert.equal(hit, 2); assert.ok(Math.abs(due - 4) < 1e-9)
})

t('days before a habit existed do not count', () => {
  const h = mk({}, ['2026-12-05', '2026-12-06'], '2026-12-05')
  const s = summarize(run({ habits: [h] })[0], 30)
  assert.equal(s.pct, 100)
})

t('sleep rows: hours target and bedtime need data', () => {
  const sleep = {}
  keys(0, 10).forEach((k, i) => { sleep[k] = { ms: (i % 2 ? 6 : 8.5) * 36e5, bed: new Date(k + 'T23:00').getTime() - 864e5 } })
  const rows = run({ sleep })
  const hours = rows.find(r => r.id === 'sleep-hours'), bed = rows.find(r => r.id === 'sleep-bed')
  assert.equal(Math.round(summarize(hours, 30).pct), 50)
  assert.equal(Math.round(summarize(bed, 30).pct), 100)
  assert.equal(run({ sleep: { '2026-12-06': { ms: 3e7, bed: 1 } } }).some(r => r.id === 'sleep-bed'), false)
})

t('mood, focus, tasks, journal rows only appear with data', () => {
  assert.equal(run({}).length, 0)
  const rows = run({ moods: { '2026-12-06': 4 }, focusByDay: { '2026-12-05': 25 }, tasks: [{ done: true, doneAt: new Date(2026, 11, 4, 10).getTime() }], journal: [{ date: '2026-12-03' }] })
  assert.deepEqual(rows.map(r => r.id).sort(), ['focus', 'journal', 'mood', 'tasks'])
})

t('phone under limit uses complete days only', () => {
  const phoneDays = { '2026-12-05': { available: true, totalMs: 60 * 6e4 }, '2026-12-04': { available: true, totalMs: 300 * 6e4 }, '2026-12-06': { available: true, partial: true, totalMs: 999 * 6e4 } }
  const r = run({ phoneDays }).find(x => x.id === 'phone')
  assert.equal(Math.round(summarize(r, 30).pct), 50)
  assert.equal(run({ phoneDays, settings: { screenGoal: 0 } }).some(x => x.id === 'phone'), false)
})

t('weekStrip returns 12 shares, null for empty weeks', () => {
  const s = weekStrip(run({ habits: [mk({}, keys(0, 7), '2026-11-30')] })[0])
  assert.equal(s.length, 12)
  assert.equal(s[11], 1)
  assert.equal(s[0], null)
})

t('sortRows puts steadiest first', () => {
  const a = mk({ id: 'a', name: 'A' }, keys(0, 5)), b = mk({ id: 'b', name: 'B' }, keys(0, 30))
  const rows = sortRows(run({ habits: [a, b] }), 30)
  assert.equal(rows[0].name, 'B')
})
console.log(`${n} passed`)
