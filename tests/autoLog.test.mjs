import assert from 'node:assert/strict'
import { addEntry, batchText, entriesFor, lineFor, markUndone, prevOf, undoEntry } from '../src/autoLog.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const D = '2026-12-07', Y = '2026-12-06'
const E = (id, x = {}) => ({ id, day: D, kind: 'roll', text: `t${id}`, prev: [], ...x })
const roundTrip = x => JSON.parse(JSON.stringify(x))

/** a tiny in-memory data layer with the same action names as useData() */
const fake = () => {
  const d = { tasks: [{ id: 'a', title: 'Call mum', today: D, time: '09:00' }], focus: [{ id: 'f1', minutes: 30 }], settings: { focusLen: 25 }, habits: [{ id: 'h', remind: '08:00' }] }
  d.updateTask = (id, p) => { d.tasks = d.tasks.map(x => (x.id === id ? { ...x, ...p } : x)) }
  d.removeFocus = id => { d.focus = d.focus.filter(f => f.id !== id) }
  d.updateSettings = p => { d.settings = { ...d.settings, ...p } }
  d.updateHabit = (id, p) => { d.habits = d.habits.map(x => (x.id === id ? { ...x, ...p } : x)) }
  return d
}

t('addEntry: adds to that day and entriesFor reads it back', () => {
  const log = addEntry({}, E('1'))
  assert.deepEqual(entriesFor(log, D).map(e => e.id), ['1'])
  assert.equal(entriesFor(log, D)[0].undone, false)
  assert.deepEqual(entriesFor(log, Y), [])
})
t('addEntry: entries from an earlier day drop out', () => {
  const log = addEntry(addEntry({}, E('old', { day: Y })), E('1'))
  assert.deepEqual(Object.keys(log), [D])
})
t('addEntry: at most 20 a day, the newest kept', () => {
  let log = {}
  for (let i = 0; i < 25; i++) log = addEntry(log, E(String(i)))
  const l = entriesFor(log, D)
  assert.equal(l.length, 20); assert.equal(l[0].id, '5'); assert.equal(l.at(-1).id, '24')
})
t('addEntry: gives an entry without an id one', () => {
  const { id, ...rest } = E('x')
  assert.ok(entriesFor(addEntry({}, rest), D)[0].id)
})
t('entriesFor: tolerates an empty or missing log', () => {
  assert.deepEqual(entriesFor(undefined, D), []); assert.deepEqual(entriesFor({}, D), [])
})
t('markUndone: marks the entry, keeps it in the list', () => {
  const log = markUndone(addEntry(addEntry({}, E('1')), E('2')), D, '1')
  assert.deepEqual(entriesFor(log, D).map(e => [e.id, e.undone]), [['1', true], ['2', false]])
})

t('prevOf: the previous value of each patched field, null when it was missing', () => {
  assert.deepEqual(prevOf('tasks', { id: 'a', today: D }, { today: '2026-12-08', time: '10:00' }), { store: 'tasks', id: 'a', fields: { today: D, time: null } })
  assert.deepEqual(prevOf('settings', { focusLen: 25 }, { focusLen: 50 }), { store: 'settings', fields: { focusLen: 25 } })
})
t('undoEntry: restores exact task fields after a JSON round trip (an app restart)', () => {
  const d = fake(), before = { ...d.tasks[0] }
  const patch = { today: '2026-12-08', time: '14:30', mins: 20 }
  const e = E('1', { prev: [prevOf('tasks', d.tasks[0], patch)] })
  d.updateTask('a', patch)
  undoEntry(roundTrip(e), d)
  assert.deepEqual({ ...d.tasks[0], mins: d.tasks[0].mins ?? undefined }, { ...before, mins: undefined })
  assert.equal(d.tasks[0].mins, null)
})
t('undoEntry: focus detection undo removes the added entries', () => {
  const d = fake()
  const e = E('1', { kind: 'focus', prev: [{ store: 'focus', id: 'f1', fields: null }] })
  undoEntry(roundTrip(e), d)
  assert.deepEqual(d.focus, [])
})
t('undoEntry: settings and habit fields go back', () => {
  const d = fake()
  const e = E('1', { kind: 'tune', prev: [prevOf('settings', d.settings, { focusLen: 50 }), prevOf('habits', d.habits[0], { remind: '19:00' })] })
  d.updateSettings({ focusLen: 50 }); d.updateHabit('h', { remind: '19:00' })
  undoEntry(roundTrip(e), d)
  assert.equal(d.settings.focusLen, 25); assert.equal(d.habits[0].remind, '08:00')
})
t('undoEntry: an undone entry does nothing the second time', () => {
  const d = fake()
  const e = { ...E('1', { prev: [prevOf('tasks', d.tasks[0], { today: '2026-12-08' })] }), undone: true }
  d.updateTask('a', { today: '2026-12-08' })
  undoEntry(e, d)
  assert.equal(d.tasks[0].today, '2026-12-08')
})

t('batchText: one change says what happened, more are counted', () => {
  assert.equal(batchText([E('1', { text: 'Call mum moved to tomorrow' })]), 'Call mum moved to tomorrow')
  assert.equal(batchText([E('1'), E('2'), E('3')]), '3 things done for you')
})
t('lineFor: groups by kind, skips undone, empty without changes', () => {
  const focus = [{ id: 'f1', minutes: 30 }, { id: 'f2', minutes: 20 }]
  const task = id => ({ store: 'tasks', id, fields: {} })
  const l = [
    E('1', { kind: 'roll', prev: [task('a'), task('b')] }),
    E('2', { kind: 'focus', prev: [{ store: 'focus', id: 'f1', fields: null }, { store: 'focus', id: 'f2', fields: null }] }),
    E('3', { kind: 'reslot', prev: [task('c')] }),
    { ...E('4', { kind: 'plan', prev: [task('d')] }), undone: true },
  ]
  assert.equal(lineFor(l, focus), 'moved 3 tasks, logged 50m focus')
  assert.equal(lineFor([E('1', { kind: 'plan', prev: [task('a')] }), E('2', { kind: 'tune', prev: [] })], []), 'planned 1 task, tuned 1 setting')
  assert.equal(lineFor([E('1', { kind: 'focus', prev: [{ store: 'focus', id: 'f9', fields: null }] })], [{ id: 'f9', minutes: 95 }]), 'logged 1h 35m focus')
  assert.equal(lineFor([], []), '')
  assert.equal(lineFor([{ ...E('1'), undone: true }], []), '')
})
console.log(`# ${n} passed`)
