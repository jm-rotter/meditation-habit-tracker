process.env.TZ = 'America/New_York'
const { lastDays, minutesIn, groupByDay, weekSummary, entryFromForm, entryTs, matchEntry } = await import('../src/focusLog.js')
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ts = (y, m, d, h, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()

// 2025-03-12 is a Wednesday; DST starts 2025-03-09
eq('last 7 days end today, oldest first', lastDays('2025-03-12', 7), ['2025-03-06', '2025-03-07', '2025-03-08', '2025-03-09', '2025-03-10', '2025-03-11', '2025-03-12'])
eq('last 7 days across DST has 7 distinct keys', new Set(lastDays('2025-03-10', 7)).size, 7)
eq('last 3 days across a month end', lastDays('2025-03-01', 3), ['2025-02-27', '2025-02-28', '2025-03-01'])

// Monday 2025-03-17 with focus on the 6 days before it: the rolling window is not empty
const monday = lastDays('2025-03-17', 7)
const prevWeek = [11, 12, 13, 14, 15, 16].map(d => ({ id: 'p' + d, minutes: 25, date: `2025-03-${d}`, ts: ts(2025, 3, d, 10) }))
eq('Monday still shows the previous 6 days', groupByDay(prevWeek, monday).length, 6)
eq('minutes in the window', minutesIn(prevWeek, monday), 150)
eq('minutes skip days outside the window', minutesIn(prevWeek, lastDays('2025-03-12', 2)), 50)
eq('minutes of nothing', minutesIn([], monday), 0)

const keys = lastDays('2025-03-12', 3)
const focus = [
  { id: 'a', minutes: 25, date: '2025-03-10', ts: ts(2025, 3, 10, 9), taskId: 't1', label: 'Write' },
  { id: 'b', minutes: 25, date: '2025-03-10', ts: ts(2025, 3, 10, 14), taskId: 't1', label: 'Write' },
  { id: 'c', minutes: 0, date: '2025-03-10', ts: ts(2025, 3, 10, 15) },
  { id: 'd', minutes: 50, date: '2025-03-12', ts: ts(2025, 3, 12, 8), taskId: 't2', label: 'Gone' },
  { id: 'e', minutes: 10, date: '2025-03-05', ts: ts(2025, 3, 5, 8), taskId: 't1', label: 'Write' },
  { minutes: 20, date: '2025-03-11' }, // old: no id, no ts
]
const g = groupByDay(focus, keys)
eq('days newest first', g.map(d => d.key), ['2025-03-12', '2025-03-11', '2025-03-10'])
eq('sorted by ts desc, skips no-minutes', g[2].items.map(f => f.id), ['b', 'a'])
eq('day total', g[2].total, 50)
eq('old entry without ts kept', g[1].items.length, 1)
eq('old entry ts falls back to noon', entryTs({ date: '2025-03-11' }), ts(2025, 3, 11, 12))
eq('empty', groupByDay([], keys), [])

const tasks = [{ id: 't1', title: 'Write report' }, { id: 't2', title: 'Plan' }]
const prev = lastDays('2025-03-09', 7)
const s = weekSummary(focus, tasks, keys, prev)
eq('total', s.total, 120)
eq('delta vs last week', s.delta, 110)
eq('top by minutes, live title, ties by title', s.top.map(t => [t.title, t.minutes]), [['Plan', 50], ['Write report', 50], ['Focus', 20]])
eq('summary of nothing', weekSummary([], tasks, keys, prev), { total: 0, delta: 0, top: [] })

const now = ts(2025, 3, 12, 15)
const base = { minutes: 25, dateKey: '2025-03-12', endHM: '10:00', taskId: 't1', tasks, now }
eq('entry', entryFromForm(base), { minutes: 25, taskId: 't1', label: 'Write report', completed: true, manual: true, date: '2025-03-12', ts: ts(2025, 3, 12, 10) })
eq('clamp high', entryFromForm({ ...base, minutes: 999 }).minutes, 240)
eq('clamp low', entryFromForm({ ...base, minutes: 0 }).minutes, 1)
eq('non-number minutes', entryFromForm({ ...base, minutes: 'x' }).minutes, 25)
eq('future rejected', entryFromForm({ ...base, endHM: '16:00' }), null)
eq('future date rejected', entryFromForm({ ...base, dateKey: '2025-03-13' }), null)
eq('no task', entryFromForm({ ...base, taskId: null }).label, 'Focus')
eq('no task id', entryFromForm({ ...base, taskId: null }).taskId, null)
eq('deleted task keeps label', entryFromForm({ ...base, taskId: 'zz', keepLabel: 'Old' }).label, 'Old')
eq('bad time rejected', entryFromForm({ ...base, endHM: '' }), null)

const o = { minutes: 5 }
eq('match by id', matchEntry({ id: 'x' }, 'x'), true)
eq('match by ref', matchEntry(o, o), true)
eq('no id never matches other object', matchEntry(o, { minutes: 5 }), false)
console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
