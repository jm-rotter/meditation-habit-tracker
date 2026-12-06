import assert from 'node:assert/strict'
import { moodPatterns, moodCalendar, MIN_DAYS } from '../src/moodPatterns.js'
import { addDays, dayKey, parseKey } from '../src/store.js'

// 2026-12-06 is a Sunday.
const today = '2026-12-06'
const back = n => dayKey(addDays(parseKey(today), -n))
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const base = { moodTags: {}, habits: [], habitDone: () => false, minutesByDay: {}, focusByDay: {}, journal: [], today }
/** moods for the last `count` days (back(0..count-1)) using values from vals (cycled) */
const series = (count, vals) => Object.fromEntries(Array.from({ length: count }, (_, i) => [back(i), vals[i % vals.length]]))
const ids = r => [...r.lifts, ...r.drags].map(f => f.id)

t('fewer than 8 mood days: not ready, need = how many more', () => {
  assert.equal(MIN_DAYS, 8)
  const r = moodPatterns({ ...base, moods: series(5, [3]) })
  assert.equal(r.ready, false); assert.equal(r.need, 3); assert.equal(r.days, 5)
  assert.deepEqual(r.lifts, []); assert.deepEqual(r.drags, [])
  assert.equal(moodPatterns({ ...base, moods: {} }).need, 8)
  assert.equal(moodPatterns({ moods: undefined, today }).need, 8)
})
t('8 days is ready with need 0; days outside the window and junk values do not count', () => {
  const moods = { ...series(7, [3]), [back(60)]: 4, [back(90)]: 4, '2026-12-07': 5, [back(8)]: 0, [back(9)]: 'x' }
  const r = moodPatterns({ ...base, moods })
  assert.equal(r.days, 7); assert.equal(r.ready, false); assert.equal(r.need, 1)
  const r2 = moodPatterns({ ...base, moods: { ...moods, [back(59)]: 2 } })
  assert.equal(r2.ready, true); assert.equal(r2.need, 0)
})
t('tag lift: Exercise days higher, diff and counts right, ordered desc', () => {
  // 10 days: Exercise on 4 days at mood 5, Friends on 3 days at mood 4 (+ one Exercise overlap), rest at 2
  const moods = series(10, [2])
  const moodTags = {}
  for (const i of [0, 1, 2, 3]) { moods[back(i)] = 5; moodTags[back(i)] = ['Exercise'] }
  for (const i of [4, 5, 6]) { moods[back(i)] = 4; moodTags[back(i)] = ['Friends'] }
  moodTags[back(0)] = ['Exercise', 'Friends'] // Friends: 5,4,4,4 = 4.25 vs 5,5,5,2,2,2 = 3.5 -> +0.75
  const r = moodPatterns({ ...base, moods, moodTags })
  assert.equal(r.ready, true)
  assert.deepEqual(r.lifts.map(f => f.id), ['tag:Exercise', 'tag:Friends'])
  const ex = r.lifts[0]
  assert.equal(ex.label, 'Exercise'); assert.ok(ex.icon)
  assert.equal(ex.nWith, 4); assert.equal(ex.nWithout, 6)
  assert.ok(Math.abs(ex.diff - (5 - 3)) < 1e-9)
  assert.ok(Math.abs(r.lifts[1].diff - 0.75) < 1e-9)
  assert.deepEqual(r.drags, [])
})
t('a factor with fewer than 3 days on either side is left out', () => {
  const moods = series(10, [3]), moodTags = {}
  for (const i of [0, 1]) { moods[back(i)] = 5; moodTags[back(i)] = ['Nature'] } // only 2 with
  for (let i = 2; i < 10; i++) moodTags[back(i)] = ['Work']; moods[back(0)] = 5 // Work: 8 with, 2 without
  const r = moodPatterns({ ...base, moods, moodTags })
  assert.ok(!ids(r).includes('tag:Nature')); assert.ok(!ids(r).includes('tag:Work'))
})
t('small differences (< 0.3) are left out', () => {
  const moods = series(10, [3, 4]), moodTags = {}
  for (const i of [0, 1, 2, 3]) moodTags[back(i)] = ['Food'] // 3,4,3,4 vs 3,4,3,4,3,4: diff 0
  assert.deepEqual(ids(moodPatterns({ ...base, moods, moodTags })), [])
})
t('drags: Screen time counted as a drag when negative, drags ordered asc (worst first)', () => {
  const moods = series(12, [5]), moodTags = {}
  for (const i of [0, 1, 2]) { moods[back(i)] = 1; moodTags[back(i)] = ['Screen time'] }
  for (const i of [3, 4, 5]) { moods[back(i)] = 3; moodTags[back(i)] = ['Work'] }
  const r = moodPatterns({ ...base, moods, moodTags })
  assert.deepEqual(r.drags.map(f => f.id), ['tag:Screen time', 'tag:Work'])
  assert.ok(r.drags[0].diff < r.drags[1].diff && r.drags[1].diff < 0)
  assert.deepEqual(r.lifts, [])
})
t('caps: at most 3 lifts and 2 drags', () => {
  const moods = series(20, [3]), moodTags = {}
  const ups = ['Exercise', 'Friends', 'Nature', 'Family'], downs = ['Work', 'Study', 'Screen time']
  ups.forEach((tag, j) => [0, 1, 2].forEach(i => { const k = back(j * 3 + i); moods[k] = 5; moodTags[k] = [tag] }))
  downs.forEach((tag, j) => [0, 1, 2].forEach(i => { const k = back(12 + j * 3 + i); moods[k] = 1; moodTags[k] = [tag] }))
  const r = moodPatterns({ ...base, moods, moodTags })
  assert.equal(r.lifts.length, 3); assert.equal(r.drags.length, 2)
})
t('habits: only scheduled days after created count; rest days excluded', () => {
  // Mon/Wed/Fri habit created 2026-11-16. Window: 21 days back to 2026-11-16 .. 2026-12-06.
  const moods = series(21, [3])
  const h = { id: 'run', name: 'Run', icon: '🏃', created: '2026-11-16', schedule: { type: 'days', days: [1, 3, 5] }, skip: {} }
  const done = new Set()
  const sched = Object.keys(moods).filter(k => [1, 3, 5].includes(parseKey(k).getDay())).sort() // 9 days
  assert.equal(sched.length, 9)
  sched.slice(0, 4).forEach(k => { done.add(k); moods[k] = 5 }) // 4 done, mood 5
  h.skip[sched[4]] = true; moods[sched[4]] = 1 // a rest day with a terrible mood: must not count
  // off-schedule days with bad moods must not count either
  Object.keys(moods).filter(k => parseKey(k).getDay() === 2).forEach(k => { moods[k] = 1 })
  const r = moodPatterns({ ...base, moods, habits: [h], habitDone: (hh, k) => hh.id === 'run' && done.has(k) })
  const f = r.lifts.find(x => x.id === 'habit:run')
  assert.ok(f, 'habit factor present')
  assert.equal(f.label, 'Run'); assert.equal(f.icon, '🏃')
  assert.equal(f.nWith, 4); assert.equal(f.nWithout, 4)
  assert.ok(Math.abs(f.diff - 2) < 1e-9)
})
t('habits: days before created are not counted as misses', () => {
  const moods = series(12, [3])
  const h = { id: 'w', name: 'Water', icon: '💧', created: back(5) }
  const done = new Set([back(0), back(1), back(2), back(3)])
  ;[0, 1, 2, 3].forEach(i => { moods[back(i)] = 5 })
  ;[6, 7, 8, 9, 10, 11].forEach(i => { moods[back(i)] = 1 }) // before created: would inflate the lift
  const f = moodPatterns({ ...base, moods, habits: [h], habitDone: (_, k) => done.has(k) }).lifts.find(x => x.id === 'habit:w')
  // eligible: back(0..5) = 6 days, done 4, not done 2 -> fewer than 3 without: left out
  assert.equal(f, undefined)
  const f2 = moodPatterns({ ...base, moods, habits: [{ ...h, created: undefined }], habitDone: (_, k) => done.has(k) }).lifts.find(x => x.id === 'habit:w')
  assert.equal(f2.nWithout, 8) // no created: every day counts
})
t('habits: today is not a miss until the day is over (only counts once done)', () => {
  // daily habit; 3 past misses at mood 2, 5 past done days at mood 4, today pending at mood 1
  const moods = series(9, [4])
  ;[1, 2, 3].forEach(i => { moods[back(i)] = 2 })
  moods[back(0)] = 1
  const h = { id: 'd', name: 'Daily', icon: '⭐' }
  const done = new Set([4, 5, 6, 7, 8].map(back))
  const run = d => moodPatterns({ ...base, moods, habits: [h], habitDone: (_, k) => d.has(k) }).lifts.find(x => x.id === 'habit:d')
  const f = run(done)
  assert.ok(f, 'factor present'); assert.equal(f.nWith, 5); assert.equal(f.nWithout, 3) // today left out
  assert.ok(Math.abs(f.diff - 2) < 1e-9)
  const f2 = run(new Set([...done, back(0)])) // once ticked, today counts on the "with" side
  assert.equal(f2.nWith, 6); assert.equal(f2.nWithout, 3)
})
t('meditation / focus / journal factors from the passed maps', () => {
  const moods = series(12, [3])
  const minutesByDay = {}, focusByDay = {}, journal = []
  ;[0, 1, 2].forEach(i => { moods[back(i)] = 5; minutesByDay[back(i)] = 10 })
  minutesByDay[back(11)] = 0 // zero minutes is not meditating
  ;[3, 4, 5].forEach(i => { moods[back(i)] = 2; focusByDay[back(i)] = 25 })
  focusByDay[back(6)] = 24 // under 25 does not count
  ;[7, 8, 9].forEach(i => { moods[back(i)] = 4; journal.push({ id: 'j' + i, date: back(i) }) })
  journal.push({ id: 'jj', date: back(7) }) // two entries on one day count once
  const r = moodPatterns({ ...base, moods, minutesByDay, focusByDay, journal })
  const med = r.lifts.find(f => f.id === 'meditate'), foc = r.drags.find(f => f.id === 'focus')
  assert.equal(med.label, 'Meditated'); assert.equal(med.nWith, 3); assert.equal(med.nWithout, 9)
  assert.equal(foc.label, 'Focused 25+ min'); assert.equal(foc.nWith, 3)
  const jr = moodPatterns({ ...base, moods: { ...series(12, [3]), [back(7)]: 5, [back(8)]: 5, [back(9)]: 5 }, journal })
  const j = jr.lifts.find(f => f.id === 'journal')
  assert.equal(j.label, 'Journaled'); assert.equal(j.nWith, 3); assert.ok(Math.abs(j.diff - 2) < 1e-9)
})
t('calendar: 35 cells, Monday first, last row contains today, future flagged', () => {
  const moods = { [today]: 4, [back(3)]: 2, '2026-11-02': 5 }
  const c = moodCalendar(moods, { today, weekStart: 1 })
  assert.equal(c.length, 35)
  assert.equal(c[0].key, '2026-11-02'); assert.equal(parseKey(c[0].key).getDay(), 1)
  assert.equal(c[34].key, today) // Sunday ends a Monday-first week
  assert.equal(c[34].mood, 4); assert.equal(c[0].mood, 5)
  assert.equal(c.find(x => x.key === back(3)).mood, 2)
  assert.equal(c.find(x => x.key === back(1)).mood, null)
  assert.ok(c.every(x => !x.future))
})
t('calendar: Sunday first puts today first in the last row; later cells are future', () => {
  const c = moodCalendar({}, { today, weekStart: 0 })
  assert.equal(c.length, 35)
  assert.equal(parseKey(c[0].key).getDay(), 0)
  assert.equal(c[28].key, today); assert.equal(c[28].future, false)
  assert.deepEqual(c.slice(29).map(x => x.future), [true, true, true, true, true, true])
  assert.ok(c.slice(29).every(x => x.mood === null))
  assert.ok(c.every(x => x.mood === null))
  // consecutive days
  for (let i = 1; i < 35; i++) assert.equal(c[i].key, dayKey(addDays(parseKey(c[i - 1].key), 1)))
})
t('calendar: midweek today with Monday first', () => {
  const c = moodCalendar({ '2026-12-02': 3 }, { today: '2026-12-02', weekStart: 1 }) // Wednesday
  assert.equal(c[28].key, '2026-11-30'); assert.equal(c[30].key, '2026-12-02'); assert.equal(c[30].mood, 3)
  assert.equal(c.filter(x => x.future).length, 4)
})

console.log(`${n} passed`)
