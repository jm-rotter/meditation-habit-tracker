import { learned, learnedMinutes, titleWords } from '../src/taskEstimate.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ts = (d, h = 9) => new Date(2026, 11, d, h).getTime()
const f = (taskId, minutes, d = 1, h = 9) => ({ id: `${taskId}-${d}-${h}-${minutes}`, taskId, minutes, ts: ts(d, h), date: `2026-12-${String(d).padStart(2, '0')}` })
const done = (id, title, tags = []) => ({ id, title, tags, done: true, doneAt: ts(5) })

// ---- no history ----
const fresh = { id: 'n', title: 'Write the quarterly report', tags: ['work'], done: false }
eq('no history: null', learnedMinutes(fresh, { focus: [], tasks: [fresh] }), null)
eq('no args: null', learnedMinutes(fresh, {}), null)
eq('too few similar (2 by tag): null', learnedMinutes(fresh, { focus: [f('a', 50), f('b', 50)], tasks: [fresh, done('a', 'x', ['work']), done('b', 'y', ['work'])] }), null)
eq('similar done tasks without focus do not count', learnedMinutes(fresh, { focus: [f('a', 50), f('b', 50)], tasks: [fresh, done('a', 'x', ['work']), done('b', 'y', ['work']), done('c', 'z', ['work'])] }), null)

// ---- a tag match: median of 3+ done tasks sharing a tag, rounded to 5 ----
const tagged = [fresh, done('a', 'Slides', ['work']), done('b', 'Budget', ['work', 'q4']), done('c', 'Email', ['work']), done('d', 'Gym', ['health'])]
const tagFocus = [f('a', 25), f('a', 25, 2), f('b', 40), f('c', 25), f('c', 25, 2), f('c', 22, 3), f('d', 90)]
eq('tag match: median 50 of 40/50/72', learnedMinutes(fresh, { focus: tagFocus, tasks: tagged }), 50)
eq('tag match detail', learned(fresh, { focus: tagFocus, tasks: tagged }), { mins: 50, n: 3, from: 'similar', left: false })
eq('untagged, unrelated title: null', learnedMinutes({ id: 'u', title: 'Water plants', done: false }, { focus: tagFocus, tasks: tagged }), null)
eq('rounded to 5', learnedMinutes(fresh, { focus: [f('a', 42), f('b', 43), f('c', 44)], tasks: tagged }), 45)

// ---- a title match: 2+ shared title words (case, punctuation and small words ignored) ----
const titled = [
  { id: 'q', title: 'Review pull request', done: false },
  done('r1', 'Review the pull request for auth'), done('r2', 'review PULL-request: search'), done('r3', 'Pull request review (UI)'),
  done('r4', 'Review notes'), // one shared word only
]
const titleFocus = [f('r1', 30), f('r2', 20), f('r3', 75), f('r4', 200)]
eq('title words', titleWords('Review the pull-request for AUTH!'), ['review', 'pull', 'request', 'auth'])
eq('title match: median 30', learned(titled[0], { focus: titleFocus, tasks: titled }), { mins: 30, n: 3, from: 'similar', left: false })

// ---- a partly done task: minus focus already spent, at least 15 ----
const part = { ...fresh, id: 'p' }
const withPart = [...tagged.slice(1), part]
eq('partly done: 50 - 20 = 30', learned(part, { focus: [...tagFocus, f('p', 20, 6)], tasks: withPart }), { mins: 30, n: 3, from: 'similar', left: true })
eq('partly done: never below 15', learnedMinutes(part, { focus: [...tagFocus, f('p', 45, 6)], tasks: withPart }), 15)

// ---- a repeating task: its own past focus (median per earlier day), before similar tasks ----
const rep = { id: 'rep', title: 'Weekly review', tags: ['work'], repeat: { every: 'week' }, done: false, doneAt: ts(8, 18), completions: [ts(1, 18), ts(4, 18), ts(8, 18)] }
const repFocus = [f('rep', 25, 1), f('rep', 20, 1, 10), f('rep', 60, 4), f('rep', 35, 8), ...tagFocus]
eq('repeating: own history (45 = median of 45/60/35)', learned(rep, { focus: repFocus, tasks: [...tagged, rep] }), { mins: 45, n: 3, from: 'own', left: false })
eq('repeating: this occurrence already started (after last completion)', learned(rep, { focus: [...repFocus, f('rep', 25, 9)], tasks: [...tagged, rep] }), { mins: 20, n: 3, from: 'own', left: true })
eq('repeating without own focus falls back to similar', learned({ ...rep, completions: [], doneAt: null }, { focus: tagFocus, tasks: [...tagged, rep] }), { mins: 50, n: 3, from: 'similar', left: false })
eq('non-repeating task ignores own history for the base', learnedMinutes({ ...rep, repeat: null }, { focus: repFocus.filter(x => x.taskId === 'rep'), tasks: [rep] }), null)

// ---- the task itself and open tasks are never "similar" ----
const open = [fresh, { id: 'o1', title: 'Report a', tags: ['work'], done: false }, { id: 'o2', title: 'Report b', tags: ['work'], done: false }, { id: 'o3', title: 'Report c', tags: ['work'], done: false }]
eq('open tasks do not teach', learnedMinutes(fresh, { focus: [f('o1', 40), f('o2', 40), f('o3', 40)], tasks: open }), null)

console.log(`taskEstimate: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
