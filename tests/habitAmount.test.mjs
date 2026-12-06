import { goalOf, countOn, stepPatch, fullPatch, amountLabel, GOAL_MIN, GOAL_MAX, COUNT_MAX } from '../src/habitAmount.js'

const T = '2026-12-06', Y = '2026-12-05'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const apply = (h, p) => ({ ...h, ...p })
const step = (h, d, k = T, nowMin = 600) => apply(h, stepPatch(h, k, d, { today: T, nowMin }))

// ---- goalOf ----
eq('no goal', goalOf({ done: {} }), null)
eq('null goal', goalOf({ goal: null }), null)
eq('no habit', goalOf(undefined), null)
eq('goal 1 -> null', goalOf({ goal: { n: 1, unit: 'glasses' } }), null)
eq('goal 0 -> null', goalOf({ goal: { n: 0 } }), null)
eq('goal NaN -> null', goalOf({ goal: { n: 'x' } }), null)
eq('goal ok', goalOf({ goal: { n: 8, unit: 'glasses' } }), { n: 8, unit: 'glasses' })
eq('goal default unit', goalOf({ goal: { n: 3 } }), { n: 3, unit: 'times' })
eq('goal blank unit', goalOf({ goal: { n: 3, unit: '  ' } }), { n: 3, unit: 'times' })
eq('goal unit trimmed + capped 16', goalOf({ goal: { n: 3, unit: '  a very long unit name here ' } }).unit, 'a very long unit')
eq('goal above max clamps', goalOf({ goal: { n: 500 } }).n, GOAL_MAX)
eq('goal fraction floors', goalOf({ goal: { n: 4.7 } }).n, 4)
eq('auto habit never has an amount', goalOf({ auto: 'meditate', goal: { n: 5 } }), null)
eq('bounds', [GOAL_MIN, GOAL_MAX, COUNT_MAX], [2, 50, 99])

// ---- countOn ----
const H = { id: 'w', goal: { n: 8, unit: 'glasses' }, done: {}, at: {} }
eq('count empty', countOn(H, T), 0)
eq('count stored', countOn({ ...H, counts: { [T]: 3 } }, T), 3)
eq('done without counts (reminder Done) -> n', countOn({ ...H, done: { [T]: true } }, T), 8)
eq('done with lower count -> n', countOn({ ...H, done: { [T]: true }, counts: { [T]: 2 } }, T), 8)
eq('done with higher count keeps it', countOn({ ...H, done: { [T]: true }, counts: { [T]: 11 } }, T), 11)
eq('old habit, no counts field', countOn({ done: { [T]: true } }, T), 1)
eq('old habit, not done', countOn({ done: {} }, T), 0)

// ---- stepPatch: up to the goal ----
let h = H
for (let i = 0; i < 7; i++) h = step(h, 1)
eq('7 steps: count', h.counts, { [T]: 7 })
eq('7 steps: not done', h.done[T], undefined)
eq('7 steps: no time', h.at[T], undefined)
h = step(h, 1, T, 615)
eq('8th step: done', h.done[T], true)
eq('8th step: at set', h.at[T], 615)
eq('8th step: count', h.counts[T], 8)
h = step(h, 1, T, 700)
eq('past goal: count 9', h.counts[T], 9)
eq('past goal: at unchanged (not newly done)', h.at[T], 615)
eq('past goal: still done', h.done[T], true)

// ---- stepping back ----
h = step(h, -1); h = step(h, -1)
eq('back below goal: count 7', h.counts[T], 7)
eq('back below goal: done removed', T in h.done, false)
eq('back below goal: at removed', T in h.at, false)
for (let i = 0; i < 7; i++) h = step(h, -1)
eq('down to 0 removes counts[k]', T in h.counts, false)
h = step(h, -1)
eq('never below 0', countOn(h, T), 0)
eq('never below 0: no key', T in h.counts, false)

// ---- clamp at 99 ----
eq('never above 99', stepPatch(H, T, 500, { today: T, nowMin: 1 }).counts[T], 99)
eq('99 + 1 stays 99', stepPatch({ ...H, counts: { [T]: 99 }, done: { [T]: true } }, T, 1, { today: T }).counts[T], 99)

// ---- at only for today ----
const past = stepPatch(H, Y, 8, { today: T, nowMin: 600 })
eq('past day reaches goal: done', past.done[Y], true)
eq('past day: no at', Y in past.at, false)

// ---- reminder Done then step down ----
const rem = { ...H, done: { [T]: true }, at: { [T]: 1200 } }
const r1 = apply(rem, stepPatch(rem, T, -1, { today: T }))
eq('after reminder Done, -1 -> 7', r1.counts[T], 7)
eq('after reminder Done, -1 -> not done', T in r1.done, false)
const r2 = apply(rem, stepPatch(rem, T, 1, { today: T, nowMin: 5 }))
eq('after reminder Done, +1 -> 9, keeps its time', [r2.counts[T], r2.at[T]], [9, 1200])

// ---- other days untouched, input not mutated ----
const many = { ...H, counts: { [Y]: 4 }, done: { [Y]: false }, at: {} }
const mp = stepPatch(many, T, 1, { today: T })
eq('other day count kept', mp.counts[Y], 4)
eq('input not mutated', many.counts, { [Y]: 4 })
eq('no goal -> empty patch', stepPatch({ done: {} }, T, 1, { today: T }), {})
eq('nowMin default is a minute of the day', (() => { const m = stepPatch({ ...H, counts: { [T]: 7 } }, T, 1, { today: T }).at[T]; return m >= 0 && m < 1440 })(), true)

// ---- fullPatch ----
const f1 = apply(H, fullPatch(H, Y, true))
eq('full on: counts = n', f1.counts[Y], 8)
eq('full on: done', f1.done[Y], true)
const f2 = apply(f1, fullPatch(f1, Y, false))
eq('full off: counts removed', Y in f2.counts, false)
eq('full off: done removed', Y in f2.done, false)
const f3 = fullPatch({ ...H, counts: { [T]: 3 } }, T, true, { today: T, nowMin: 42 })
eq('full on today sets at', f3.at[T], 42)
const f4 = fullPatch({ ...H, counts: { [T]: 12 } }, T, true, { today: T, nowMin: 42 })
eq('full on keeps a higher count', f4.counts[T], 12)
eq('full off clears at', T in fullPatch({ ...H, done: { [T]: true }, at: { [T]: 3 } }, T, false).at, false)
eq('full on old habit without counts field', fullPatch({ goal: { n: 2 }, done: {} }, Y, true).counts, { [Y]: 2 })

// ---- label ----
eq('label', amountLabel({ ...H, counts: { [T]: 3 } }, T), '3/8 glasses')
eq('label no goal', amountLabel({ done: {} }, T), '')

console.log(`${fail ? 'FAILED ' + fail + ', ' : ''}${pass} passed`)
if (fail) process.exit(1)
