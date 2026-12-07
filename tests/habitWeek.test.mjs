import { weekRows, cellToast } from '../src/habitWeek.js'
import assert from 'node:assert/strict'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
// today is Wednesday 2026-12-09; the window is Thu 3 .. Wed 9
const T = '2026-12-09'
const D = d => `2026-12-${String(d).padStart(2, '0')}`
const H = (id, x = {}) => ({ id, name: id, created: '2026-11-01', done: {}, ...x })
const on = (...ds) => Object.fromEntries(ds.map(d => [D(d), true]))
const done = (h, k) => !!h.done[k]
const rows = (habits, opts = {}) => weekRows(habits, T, { done, weekStart: 1, ...opts })
const row = (h, opts) => rows([h], opts)[0]
const states = r => r.cells.map(c => c.state).join(' ')

t('empty list', () => assert.deepEqual(rows([]), []))
t('seven cells ending today, oldest first', () => assert.deepEqual(row(H('a')).cells.map(c => c.k), [3, 4, 5, 6, 7, 8, 9].map(D)))
t('daily: done, missed, today still open; n/of over the 7 days', () => {
  const r = row(H('a', { done: on(3, 4, 6, 8) }))
  assert.equal(states(r), 'done done missed done missed done open')
  assert.deepEqual([r.n, r.of], [4, 7])
})
t('daily done today', () => { const r = row(H('a', { done: on(9) })); assert.equal(r.cells[6].state, 'done'); assert.deepEqual([r.n, r.of], [1, 7]) })
t('days of week: unscheduled days are off and leave the target', () => {
  // Mon Wed Fri: window has Fri 4, Mon 7, Wed 9
  const r = row(H('a', { schedule: { type: 'days', days: [1, 3, 5] }, done: on(4) }))
  assert.equal(states(r), 'off done off off missed off open')
  assert.deepEqual([r.n, r.of], [1, 3])
})
t('days of week: a tick on an unscheduled day shows done but is not counted', () => {
  const r = row(H('a', { schedule: { type: 'days', days: [1, 3, 5] }, done: on(5) }))
  assert.equal(r.cells[2].state, 'done'); assert.deepEqual([r.n, r.of], [0, 3])
})
t('2x a week: undone days are off, count is the ticks in the 7 days shown against the target', () => {
  // week starts Mon 7: Fri 4 is last week, but it is on screen, so it counts; today stays open (this week has 1)
  const r = row(H('a', { schedule: { type: 'weekly', count: 2 }, done: on(4, 7) }))
  assert.equal(states(r), 'off done off off done off open')
  assert.deepEqual([r.n, r.of], [2, 2])
})
t('2x a week: the count is capped at the target', () => {
  const r = row(H('a', { schedule: { type: 'weekly', count: 2 }, done: on(3, 4, 5) }))
  assert.deepEqual([r.n, r.of], [2, 2])
})
t('2x a week: today is off once the target is met', () => {
  const r = row(H('a', { schedule: { type: 'weekly', count: 2 }, done: on(7, 8) }))
  assert.equal(r.cells[6].state, 'off'); assert.deepEqual([r.n, r.of], [2, 2])
})
t('2x a week: Sunday week start decides whether today is still due', () => {
  // weeks start Sun 6: Sun 6 and Mon 7 meet the target, so today is off
  const h = H('a', { schedule: { type: 'weekly', count: 2 }, done: on(6, 7) })
  assert.equal(row(h, { weekStart: 0 }).cells[6].state, 'off')
  assert.equal(row(h).cells[6].state, 'open')
})
t('rest day is rest and leaves the target', () => {
  const r = row(H('a', { done: on(3), skip: { [D(5)]: true } }))
  assert.equal(r.cells[2].state, 'rest'); assert.deepEqual([r.n, r.of], [1, 6])
})
t('a done day wins over a rest flag', () => assert.equal(row(H('a', { done: on(5), skip: { [D(5)]: true } })).cells[2].state, 'done'))
t('paused: paused days say paused and leave the target', () => {
  const r = row(H('a', { done: on(3), pausedFrom: D(7), pausedUntil: D(11) }))
  assert.equal(states(r), 'done missed missed missed paused paused paused')
  assert.deepEqual([r.n, r.of], [1, 4])
})
t('created mid-week: earlier days are before and leave the target', () => {
  const r = row(H('a', { created: D(6), done: on(6) }))
  assert.equal(states(r), 'before before before done missed missed open')
  assert.deepEqual([r.n, r.of], [1, 4])
})
t('created mid-week: an earlier tick moves the start back', () => assert.equal(states(row(H('a', { created: D(6), done: on(5) }))), 'before before done missed missed missed open'))
t('no created date: every day counts', () => assert.equal(row({ id: 'a', name: 'a', done: {} }).of, 7))
t('amount habit: a partly done day is part, not done', () => {
  const r = row(H('a', { goal: { n: 8, unit: 'glasses' }, counts: { [D(8)]: 3, [D(9)]: 2, [D(7)]: 8 }, done: on(7) }))
  assert.equal(states(r), 'missed missed missed missed done part part')
  assert.deepEqual([r.n, r.of], [1, 7])
})
t('auto-tracked habits use the done predicate', () => {
  const h = H('a', { auto: 'meditate' })
  const r = weekRows([h], T, { done: (x, k) => k === D(8) })[0]
  assert.equal(r.cells[5].state, 'done'); assert.equal(r.n, 1)
})
t('rows carry id and part, ordered by part of day, list order kept within a part', () => {
  const r = rows([H('read', { part: 'evening' }), H('water'), H('run', { part: 'morning' }), H('yoga', { part: 'morning' })])
  assert.deepEqual(r.map(x => [x.id, x.part]), [['run', 'morning'], ['yoga', 'morning'], ['read', 'evening'], ['water', 'any']])
})
t('weekStart defaults to Monday', () => {
  const h = H('a', { schedule: { type: 'weekly', count: 2 }, done: on(6, 7) })
  assert.equal(weekRows([h], T, { done })[0].cells[6].state, 'open')
})

t('cellToast: today reads like the board', () => { assert.equal(cellToast('Run', T, T, true), 'Run done'); assert.equal(cellToast('Run', T, T, false), 'Run unticked') })
t('cellToast: other days name the weekday', () => { assert.equal(cellToast('Run', D(8), T, true), 'Run · Tue done'); assert.equal(cellToast('Run', D(3), T, false), 'Run · Thu unticked') })

console.log(`${n} passed`)
