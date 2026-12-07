import assert from 'node:assert/strict'
import { consistencyRows, summarize, weekStrip, sortRows, dayScore, yearCells, steadyWeeks, heatCells, dayLine } from '../src/consistency.js'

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
  const h = mk({}, ['2026-12-05', '2026-12-06'], '2026-11-25')
  const r = run({ habits: [h] })[0]
  assert.equal(r.cells.filter(c => c.d > 0).length, 12)
  assert.equal(r.start, '2026-11-25')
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
  const phoneDays = { '2026-12-06': { available: true, partial: true, totalMs: 999 * 6e4 } }
  keys(1, 10).forEach((k, i) => { phoneDays[k] = { available: true, totalMs: (i % 2 ? 300 : 60) * 6e4 } })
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

t('a row with fewer than 7 tracked days in the range is new: pct null, sorted after rows with data', () => {
  const rows = run({ habits: [mk({ id: 'a', name: 'A' }, keys(0, 3))], tasks: [{ done: true, doneAt: new Date(2026, 11, 6, 9).getTime() }] })
  const tasks = rows.find(r => r.id === 'tasks')
  assert.equal(summarize(tasks, 30).pct, null)
  assert.equal(summarize(tasks, 30).fresh, true)
  assert.equal(summarize(tasks, 30).trend, null)
  assert.equal(sortRows(rows, 30)[0].id, 'a')
  const s7 = summarize(rows.find(r => r.id === 'a'), 7)
  assert.equal(Math.round(s7.pct), 43)
})

t('a row with old data but nothing due in the range is not new', () => {
  const r = run({ journal: [{ date: '2026-10-01' }] })[0]
  const s = summarize(r, 7)
  assert.equal(s.pct, 0)
  assert.equal(s.fresh, false)
})

t('one sleep night 10 days ago is new, not 100%, and sorts after a mood row at 50%', () => {
  const night = keys(10, 1)[0]
  const moods = Object.fromEntries(keys(0, 30).filter((_, i) => i % 2).map(k => [k, 3]))
  const rows = run({ sleep: { [night]: { ms: 9 * 36e5 } }, moods })
  const sleep = rows.find(r => r.id === 'sleep-hours'), mood = rows.find(r => r.id === 'mood')
  assert.deepEqual([summarize(sleep, 30).pct, summarize(sleep, 30).fresh], [null, true])
  assert.ok(summarize(mood, 30).pct > 40 && summarize(mood, 30).pct < 60)
  assert.deepEqual(sortRows(rows, 30).map(r => r.id), ['mood', 'sleep-hours'])
})

t('a Mon-only habit created 14 days ago has too few due days in 30: new, no pct', () => {
  const h = mk({ schedule: { type: 'days', days: [1] } }, keys(0, 14), keys(13, 1)[0])
  const s = summarize(run({ habits: [h] })[0], 30)
  assert.deepEqual([s.pct, s.fresh], [null, true])
})

t('an old Mon-only habit in a 7-day range has no pct but is not new', () => {
  const h = mk({ schedule: { type: 'days', days: [1] } }, keys(0, 120), '2026-06-01')
  const s = summarize(run({ habits: [h] })[0], 7)
  assert.deepEqual([s.pct, s.fresh], [null, false])
  assert.equal(Math.round(summarize(run({ habits: [h] })[0], 90).pct), 100)
})

// --- year grid ---
const two = [mk({ id: 'a', name: 'A' }, ['2026-12-01', '2026-12-02']), mk({ id: 'b', name: 'B' }, ['2026-12-01'])]
const done = (h, k) => !!h.done[k]
const opts = { weekStart: 1, today }

t('dayScore counts due habits and how many were done', () => {
  assert.deepEqual(dayScore(two, done, '2026-12-01', opts), { h: 2, d: 2, done: 2, due: 2 })
  assert.deepEqual(dayScore(two, done, '2026-12-02', opts), { h: 1, d: 2, done: 1, due: 2 })
})

t('dayScore leaves out rest days and paused habits', () => {
  const rest = mk({ id: 'r', skip: { '2026-12-03': true } }, [])
  const paused = mk({ id: 'p', pausedFrom: '2026-12-02', pausedUntil: '2026-12-04' }, [])
  const s = dayScore([...two, rest, paused], done, '2026-12-03', opts)
  assert.equal(s.due, 2)
  assert.equal(dayScore([...two, rest, paused], done, '2026-12-05', opts).due, 4)
})

t('dayScore is null when nothing is due', () => {
  const mwf = mk({ schedule: { type: 'days', days: [1, 3, 5] } }, [])
  assert.equal(dayScore([mwf], done, '2026-12-01', opts), null) // Tuesday
  assert.equal(dayScore(two, done, '2025-12-01', opts), null) // before the habits existed
  assert.equal(dayScore([], done, '2026-12-01', opts), null)
})

t('yearCells: 53 weeks from the week start, ending with this week, future days empty', () => {
  const cells = yearCells({ habits: two, habitDone: done, today: '2026-12-02', weekStart: 1 })
  assert.equal(cells.length, 371)
  assert.equal(new Date(cells[0].k + 'T00:00').getDay(), 1)
  assert.equal(cells.at(-1).k, '2026-12-06')
  assert.equal(cells.find(c => c.k === '2026-12-02').s, 0.5)
  assert.equal(cells.find(c => c.k === '2026-12-03').future, true)
  assert.equal(cells.find(c => c.k === '2026-12-03').s, null)
  assert.equal(cells.find(c => c.k === '2025-12-10').s, null)
  const sun = yearCells({ habits: [], habitDone: done, today: '2026-12-06', weekStart: 0 })
  assert.equal(sun[0].k.length, 10); assert.equal(new Date(sun[0].k + 'T00:00').getDay(), 0); assert.equal(sun.at(-1).k, '2026-12-12')
})

t('steadyWeeks: full weeks at 80% or more, weeks with nothing due and this week left out', () => {
  // daily habit since Nov 2 (Mon); done every day Nov 2-8, 6 of 7 Nov 9-15, 4 of 7 Nov 16-22, all of Nov 23-29, nothing this week
  const ks = [...keys(28, 7), ...keys(21, 7).slice(1), ...keys(14, 7).slice(3), ...keys(7, 7)]
  const h = mk({ created: '2026-11-02' }, ks)
  const cells = yearCells({ habits: [h], habitDone: done, today: '2026-12-02', weekStart: 1 })
  assert.deepEqual(steadyWeeks(cells), { steady: 3, of: 4 })
  assert.deepEqual(steadyWeeks(cells, 2), { steady: 1, of: 2 })
  assert.deepEqual(steadyWeeks(yearCells({ habits: [], habitDone: done, today, weekStart: 1 })), { steady: 0, of: 0 })
})

t('heatCells: 13 aligned weeks of one row ending with this week, shaded by its share', () => {
  const r = run({ habits: [mk({}, ['2026-12-01'], '2026-11-01')], today: '2026-12-02' })[0]
  const c = heatCells(r, 1)
  assert.equal(c.length, 91)
  assert.equal(new Date(c[0].k + 'T00:00').getDay(), 1)
  assert.equal(c.find(x => x.k === '2026-12-01').s, 1)
  assert.equal(c.find(x => x.k === '2026-11-30').s, 0)
  assert.equal(c.find(x => x.k === '2026-10-20').s, null)
  assert.equal(c.at(-1).k, '2026-12-06'); assert.equal(c.at(-1).future, true)
})

t('dayLine: date, habits, focus and mood in one line', () => {
  assert.equal(dayLine('2026-11-03', { score: { done: 5, due: 6 }, focus: 40, mood: 4 }), 'Tue, Nov 3 · 5 of 6 habits · 40m focus · mood Good')
  assert.equal(dayLine('2026-11-03', { score: { done: 1, due: 1 } }), 'Tue, Nov 3 · 1 of 1 habit')
  assert.equal(dayLine('2026-11-03', {}), 'Tue, Nov 3 · Nothing due')
  assert.equal(dayLine('2026-11-03', { focus: 90 }), 'Tue, Nov 3 · 1h 30m focus')
})
console.log(`${n} passed`)
