import { planLoad, availableMinutes, isRound, dayStartFor } from '../src/planLoad.js'
import { rollForward } from '../src/taskDates.js'

const TODAY = '2026-12-06'
const at = (h, m = 0, day = 6) => new Date(2026, 11, day, h, m).getTime()
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const pick = (r, ...ks) => Object.fromEntries(ks.map(k => [k, r[k]]))
const L = (tasks, focus = [], now = at(10), focusLen = 25) => planLoad({ tasks, focus, today: TODAY, focusLen, now })

// empty and missing input never crash
eq('empty', L([]), { tasks: 0, rounds: 0, doneRounds: 0, leftRounds: 0, leftMin: 0, availMin: 540, over: false })
eq('no args', typeof planLoad().over, 'boolean')

// defaults: est unset counts as 1 round; only open tasks in the Today bucket count
const tasks = [
  { id: 'a', title: 'Planned', today: TODAY, done: false },                 // 1 (default)
  { id: 'b', title: 'Due today, 3 rounds', due: TODAY, est: 3, done: false }, // 3
  { id: 'c', title: 'Overdue', due: '2026-12-01', est: 2, done: false },     // 2
  { id: 'd', title: 'Done, no focus', today: TODAY, est: 4, done: true, doneAt: at(9) },
  { id: 'e', title: 'Tomorrow', due: '2026-12-07', est: 5, done: false },
  { id: 'f', title: 'Anytime', est: 5, done: false },
  { id: 'g', title: 'Planned for later', today: '2026-12-09', done: false },
]
eq('defaults', pick(L(tasks), 'tasks', 'rounds', 'doneRounds', 'leftRounds', 'leftMin'), { tasks: 3, rounds: 6, doneRounds: 0, leftRounds: 6, leftMin: 150 })
eq('focusLen 50', L(tasks, [], at(10), 50).leftMin, 300)
eq('bad est -> 1', L([{ id: 'x', today: TODAY, est: 0 }, { id: 'y', today: TODAY, est: 'lots' }]).rounds, 2)
eq('bad focusLen -> 25', L(tasks, [], at(10), 0).leftMin, 150)

// rounds already done: completed:true, or >= 80% of a round; only today, only these tasks
const f = (taskId, minutes, extra = {}) => ({ id: Math.random().toString(36), taskId, minutes, date: TODAY, ts: at(9), ...extra })
eq('isRound', [isRound({ completed: true, minutes: 3 }), isRound({ minutes: 20 }), isRound({ minutes: 19 }), isRound({ minutes: 40 }, 50)], [true, true, false, true])
const focus = [
  f('b', 25, { completed: true }),
  f('b', 20),                                         // 80%: counts
  f('b', 12),                                         // stopped early: no
  f('c', 25, { completed: true, date: '2026-12-05', ts: at(9, 0, 5) }), // yesterday: no
  f('e', 25, { completed: true }),                    // not a today task: no
  f(null, 25, { completed: true }),                   // deep work without a task: no
]
eq('rounds done', pick(L(tasks, focus), 'rounds', 'doneRounds', 'leftRounds', 'leftMin'), { rounds: 6, doneRounds: 2, leftRounds: 4, leftMin: 100 })
eq('more rounds than est: capped per task', pick(L(tasks, [f('a', 25), f('a', 25), f('a', 25)]), 'doneRounds', 'leftRounds'), { doneRounds: 1, leftRounds: 5 })
eq('entry without date uses ts', L(tasks, [{ taskId: 'a', minutes: 25, ts: at(8) }]).doneRounds, 1)

// finishing a focused task keeps its rounds as done, so progress never goes backwards
const finished = tasks.map(t => (t.id === 'b' ? { ...t, done: true, doneAt: at(11) } : t))
eq('finished with focus', pick(L(finished, focus, at(11)), 'tasks', 'rounds', 'doneRounds', 'leftRounds'), { tasks: 2, rounds: 6, doneRounds: 3, leftRounds: 3 })
eq('finished yesterday: ignored', L([{ id: 'b', est: 2, done: true, doneAt: at(11, 0, 5) }], [f('b', 25)]).rounds, 0)

// late-evening availability: until 22:00 minus 25%, never negative
eq('avail 10:00', availableMinutes(at(10)), 540)
eq('avail 17:00', availableMinutes(at(17)), 225)
eq('avail 21:20', availableMinutes(at(21, 20)), 30)
eq('avail 22:00', availableMinutes(at(22)), 0)
eq('avail 23:30', availableMinutes(at(23, 30)), 0)
eq('avail Date', availableMinutes(new Date(at(17))), 225)
eq('9 rounds at 17:00 just fits', pick(L([{ id: 'z', today: TODAY, est: 9 }], [], at(17)), 'leftMin', 'availMin', 'over'), { leftMin: 225, availMin: 225, over: false })
eq('10 rounds at 17:00 is over', L([{ id: 'z', today: TODAY, est: 10 }], [], at(17)).over, true)
eq('late: anything left is over', L([{ id: 'z', today: TODAY }], [], at(22, 30)).over, true)
eq('late: nothing left is fine', L([], [], at(23)).over, false)
eq('3 rounds at 10:00 fits', L(tasks.slice(0, 2), [], at(10)).over, false)

// repeating tasks: today's occurrence counts once; older rounds of the same task don't count
const daily = { id: 'r', title: 'Stretch', due: TODAY, repeat: { every: 'day' }, est: 2, done: false, completions: [at(9, 0, 5)] }
const oldRounds = [f('r', 25, { date: '2026-12-05', ts: at(9, 0, 5) }), f('r', 25, { date: '2026-12-04', ts: at(9, 0, 4) })]
eq('repeat open', pick(L([daily], oldRounds), 'tasks', 'rounds', 'doneRounds', 'leftRounds'), { tasks: 1, rounds: 2, doneRounds: 0, leftRounds: 2 })
eq('repeat half done', pick(L([daily], [...oldRounds, f('r', 25)]), 'doneRounds', 'leftRounds'), { doneRounds: 1, leftRounds: 1 })
// completing it rolls it to tomorrow (open, done:false): it leaves Today, its focused rounds stay done
const rolled = rollForward(daily, at(12))
eq('rolled forward', rolled.due, '2026-12-07')
eq('repeat rolled with focus', pick(L([rolled], [...oldRounds, f('r', 25)], at(12)), 'tasks', 'rounds', 'doneRounds', 'leftRounds'), { tasks: 0, rounds: 2, doneRounds: 2, leftRounds: 0 })
eq('repeat rolled without focus today', pick(L([rolled], oldRounds, at(12)), 'tasks', 'rounds', 'leftRounds'), { tasks: 0, rounds: 0, leftRounds: 0 })
eq('repeat due later: not today', L([{ ...daily, due: '2026-12-08' }]).tasks, 0)


// dayStartFor: when today's plan may start (minutes from midnight) = max(now, wake)
{
  const night = (day, wh, wm = 0) => { const w = new Date(2026, 11, day, wh, wm).getTime(); return { bed: w - 8 * 36e5, wake: w, ms: 8 * 36e5 } }
  eq('dayStart: no sleep data, small hours -> 07:00', dayStartFor({ sleep: {}, now: at(0, 9) }), 420)
  eq('dayStart: no sleep store at all -> 07:00', dayStartFor({ now: at(0, 9) }), 420)
  eq('dayStart: afternoon -> now', dayStartFor({ sleep: {}, now: at(15) }), 900)
  eq('dayStart: today’s wake time wins', dayStartFor({ sleep: { [TODAY]: night(6, 6, 15), '2026-12-05': night(5, 9) }, now: at(0, 9) }), 375)
  const past = { '2026-12-01': night(1, 8), '2026-12-02': night(2, 9), '2026-12-03': night(3, 8, 30), '2026-12-04': night(4, 6), '2026-12-05': night(5, 8, 30) }
  eq('dayStart: median wake of past nights', dayStartFor({ sleep: past, now: at(1) }), 510)
  const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => { const d = new Date(2026, 10, 10 + i); const k = `2026-11-${String(10 + i).padStart(2, '0')}`; return [k, { wake: d.setHours(i < 6 ? 11 : 6, 0, 0, 0) }] }))
  eq('dayStart: only the last 14 nights count', dayStartFor({ sleep: many, now: at(1) }), 360)
  eq('dayStart: later than wake -> now', dayStartFor({ sleep: { [TODAY]: night(6, 6) }, now: at(9, 41) }), 581)
}

// speed: 2000 tasks + 5000 focus entries
const many = Array.from({ length: 2000 }, (_, i) => ({ id: 't' + i, today: i % 2 ? TODAY : null, est: (i % 4) + 1 }))
const logs = Array.from({ length: 5000 }, (_, i) => f('t' + (i % 2000), 25, { completed: i % 3 === 0 }))
const t0 = performance.now()
for (let i = 0; i < 20; i++) L(many, logs)
console.log(`20 loads of 2000 tasks in ${(performance.now() - t0).toFixed(0)} ms`)
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
