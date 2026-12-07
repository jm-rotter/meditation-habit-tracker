import { PARTS, partOf, groupHabits, weekRing, moveId } from '../src/habitGroups.js'
import assert from 'node:assert/strict'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const K = '2026-12-02' // Wednesday
const H = (id, x = {}) => ({ id, name: id, done: {}, ...x })
const doneOf = h => k => !!h.done[k]
const by = r => ({ parts: r.parts.map(g => [g.part, g.habits.map(h => h.id)]), done: r.done.map(h => h.id), later: r.later.map(h => h.id) })
const group = (habits, opts = {}) => by(groupHabits(habits, K, { done: (h, k) => doneOf(h)(k), ...opts }))

t('PARTS in day order', () => assert.deepEqual(PARTS, ['morning', 'afternoon', 'evening', 'any']))
t('partOf: explicit part wins', () => assert.equal(partOf(H('a', { part: 'evening', remind: '07:00' })), 'evening'))
t('partOf: unknown part is ignored', () => assert.equal(partOf(H('a', { part: 'noon' })), 'any'))
t('partOf: reminder before noon is morning', () => assert.equal(partOf(H('a', { remind: '11:59' })), 'morning'))
t('partOf: reminder 12:00-16:59 is afternoon', () => { assert.equal(partOf(H('a', { remind: '12:00' })), 'afternoon'); assert.equal(partOf(H('a', { remind: '16:59' })), 'afternoon') })
t('partOf: reminder from 17:00 is evening', () => assert.equal(partOf(H('a', { remind: '17:00' })), 'evening'))
t('partOf: wake-up habit is morning', () => assert.equal(partOf(H('a', { auto: 'wake', autoTime: '07:00' })), 'morning'))
t('partOf: no phone at night is evening', () => assert.equal(partOf(H('a', { auto: 'night' })), 'evening'))
t('partOf: name hints', () => {
  assert.equal(partOf(H('a', { name: 'Morning pages' })), 'morning')
  assert.equal(partOf(H('a', { name: 'Walk after lunch' })), 'afternoon')
  assert.equal(partOf(H('a', { name: 'Evening stretch' })), 'evening')
  assert.equal(partOf(H('a', { name: 'Read before bed' })), 'evening')
})
const ticks = (mins, from = 1) => Object.fromEntries(mins.map((m, i) => [`2026-11-${String(from + i).padStart(2, '0')}`, m]))
t('partOf: 6 ticks around 07:30 are morning, even for an evening name', () => assert.equal(partOf(H('a', { name: 'Evening read', at: ticks([440, 450, 455, 450, 460, 445], 25) }), K), 'morning'))
t('partOf: tick times beat the reminder', () => assert.equal(partOf(H('a', { remind: '07:00', at: ticks([1260, 1250, 1270, 1265, 1255], 26) }), K), 'evening'))
t('partOf: fewer than 5 ticks fall back to the reminder', () => assert.equal(partOf(H('a', { remind: '07:00', at: ticks([1260, 1250, 1270, 1265], 26) }), K), 'morning'))
t('partOf: ticks older than 28 days are ignored', () => assert.equal(partOf(H('a', { remind: '07:00', at: ticks([1260, 1250, 1270, 1265, 1255], 1) }), K), 'morning'))
t('partOf: the median, not the mean', () => assert.equal(partOf(H('a', { at: ticks([400, 410, 420, 1300, 1400], 26) }), K), 'morning'))
t('partOf: explicit part beats ticks', () => assert.equal(partOf(H('a', { part: 'evening', at: ticks([440, 450, 455, 450, 460], 26) }), K), 'evening'))
t('groupHabits: uses tick times for the day it groups', () => assert.deepEqual(group([H('r', { name: 'Evening read', at: ticks([440, 450, 455, 450, 460], 26) })]).parts, [['morning', ['r']]]))
t('partOf: nothing to go on is anytime', () => assert.equal(partOf(H('Drink water')), 'any'))

t('groupHabits: empty list', () => assert.deepEqual(group([]), { parts: [], done: [], later: [] }))
t('groupHabits: due habits grouped by part in day order, empty parts hidden', () => assert.deepEqual(group([
  H('read', { part: 'evening' }), H('water'), H('run', { part: 'morning' }), H('yoga', { part: 'morning' }),
]), { parts: [['morning', ['run', 'yoga']], ['evening', ['read']], ['any', ['water']]], done: [], later: [] }))
t('groupHabits: done today moves to done, keeping order', () => assert.deepEqual(group([
  H('a', { done: { [K]: true } }), H('b'), H('c', { done: { [K]: true } }),
]), { parts: [['any', ['b']]], done: ['a', 'c'], later: [] }))
t('groupHabits: days schedule not today is later', () => assert.deepEqual(group([
  H('mon', { schedule: { type: 'days', days: [1] } }), H('wed', { schedule: { type: 'days', days: [3] } }),
]), { parts: [['any', ['wed']]], done: [], later: ['mon'] }))
t('groupHabits: weekly target met is later', () => assert.deepEqual(group([
  H('w', { schedule: { type: 'weekly', count: 2 }, done: { '2026-11-30': true, '2026-12-01': true } }),
]), { parts: [], done: [], later: ['w'] }))
t('groupHabits: weekly target not met is due', () => assert.deepEqual(group([
  H('w', { schedule: { type: 'weekly', count: 3 }, done: { '2026-11-30': true } }),
]), { parts: [['any', ['w']]], done: [], later: [] }))
t('groupHabits: paused habit is later', () => assert.deepEqual(group([
  H('p', { pausedFrom: '2026-12-01', pausedUntil: '2026-12-07' }),
]), { parts: [], done: [], later: ['p'] }))
t('groupHabits: rested today is later', () => assert.deepEqual(group([H('r', { skip: { [K]: true } })]), { parts: [], done: [], later: ['r'] }))
t('groupHabits: done counts even if not scheduled today', () => assert.deepEqual(group([
  H('mon', { schedule: { type: 'days', days: [1] }, done: { [K]: true } }),
]), { parts: [], done: ['mon'], later: [] }))
t('groupHabits: week start is passed through', () => {
  // Sunday-start week: 2026-11-29 (Sun) counts toward the week of Wed 12-02, so the target of 1 is met
  const h = H('w', { schedule: { type: 'weekly', count: 1 }, done: { '2026-11-29': true } })
  assert.deepEqual(group([h], { weekStart: 0 }).later, ['w'])
  assert.deepEqual(group([h], { weekStart: 1 }).later, [])
})

t('weekRing: daily habit, Monday week', () => assert.deepEqual(weekRing(H('a', { done: { '2026-11-30': true, '2026-12-01': true } }), doneOf(H('a', { done: { '2026-11-30': true, '2026-12-01': true } })), K), { n: 2, of: 7 }))
t('weekRing: days habit counts only its days', () => {
  const h = H('a', { schedule: { type: 'days', days: [1, 3, 5] }, done: { '2026-11-30': true } })
  assert.deepEqual(weekRing(h, doneOf(h), K), { n: 1, of: 3 })
})
t('weekRing: weekly habit uses its target, capped', () => {
  const h = H('a', { schedule: { type: 'weekly', count: 2 }, done: { '2026-11-30': true, '2026-12-01': true, [K]: true } })
  assert.deepEqual(weekRing(h, doneOf(h), K), { n: 2, of: 2 })
})
t('weekRing: rest days leave the target', () => {
  const h = H('a', { skip: { '2026-11-30': true } })
  assert.deepEqual(weekRing(h, doneOf(h), K), { n: 0, of: 6 })
})
t('weekRing: Sunday start', () => {
  const h = H('a', { done: { '2026-11-29': true } })
  assert.deepEqual(weekRing(h, doneOf(h), K, 0), { n: 1, of: 7 })
  assert.deepEqual(weekRing(h, doneOf(h), K, 1), { n: 0, of: 7 })
})

t('moveId: up', () => assert.deepEqual(moveId(['a', 'b', 'c'], 'b', -1), ['b', 'a', 'c']))
t('moveId: down', () => assert.deepEqual(moveId(['a', 'b', 'c'], 'b', 1), ['a', 'c', 'b']))
t('moveId: edges stay put', () => { assert.deepEqual(moveId(['a', 'b'], 'a', -1), ['a', 'b']); assert.deepEqual(moveId(['a', 'b'], 'b', 1), ['a', 'b']) })
t('moveId: unknown id is unchanged', () => assert.deepEqual(moveId(['a', 'b'], 'z', 1), ['a', 'b']))

console.log(`habitGroups: ${n} passed`)
