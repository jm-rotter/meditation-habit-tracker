import { weekLoad, spreadWeek } from '../src/weekPlan.js'

const TODAY = '2026-12-06' // a Sunday
const d = n => { const x = new Date(2026, 11, 6 + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
let n = 0
const task = (o = {}) => ({ id: 't' + ++n, title: 'x', done: false, mins: 60, created: n, ...o })

// weekLoad
{
  const w = weekLoad([], TODAY)
  eq('7 days from today', w.map(x => x.day), [0, 1, 2, 3, 4, 5, 6].map(d))
  eq('empty week has zero load', w.every(x => x.mins === 0 && x.count === 0), true)
}
{
  const w = weekLoad([task({ due: d(2), mins: 30 }), task({ today: d(2), mins: 45 }), task({ due: d(9) }), task({ due: d(3), done: true })], TODAY)
  eq('sums minutes and counts per day', [w[2].mins, w[2].count], [75, 2])
  eq('beyond the week and done tasks ignored', [w[3].count, w.reduce((a, x) => a + x.count, 0)], [0, 2])
}
{
  const w = weekLoad([task({ due: d(-2), mins: 20 }), task({ today: TODAY, mins: 20 })], TODAY)
  eq('overdue and planned-today count on today', [w[0].mins, w[0].count], [40, 2])
}
{
  const w = weekLoad([task({ est: 2, mins: 0, due: d(1) })], TODAY, 30)
  eq('est rounds use the focus length', w[1].mins, 60)
}

// spreadWeek
{
  const ts = [task({ today: d(1) }), task({ today: d(1) }), task({ today: d(2) })]
  eq('balanced week needs no moves', spreadWeek(ts, TODAY, { capacityMin: 240 }), [])
}
{
  const ts = [1, 2, 3, 4, 5].map(i => task({ id: 'a' + i, today: d(1), created: i }))
  const m = spreadWeek(ts, TODAY, { capacityMin: 240 })
  eq('moves the latest-created task first to a later day', m, [{ id: 'a5', from: d(1), to: d(2) }])
}
{
  const ts = [1, 2, 3, 4, 5, 6].map(i => task({ id: 'a' + i, today: d(1), created: i }))
  const m = spreadWeek(ts, TODAY, { capacityMin: 240 })
  eq('two moves go to the lightest days, never earlier than from', m.map(x => x.id + '>' + x.to), ['a6>' + d(2), 'a5>' + d(3)])
}
{
  const fixed = [
    task({ id: 'timed', today: d(1), time: '09:00' }), task({ id: 'rep', today: d(1), repeat: 'week' }),
    task({ id: 'urg', today: d(1), urgent: true }), task({ id: 'done', today: d(1), done: true }),
  ]
  const ts = [...fixed, ...[1, 2, 3, 4].map(i => task({ id: 'f' + i, today: d(1), created: 0 }))]
  const moved = spreadWeek(ts, TODAY, { capacityMin: 120 }).map(x => x.id)
  eq('timed, repeating, urgent and done tasks never move', moved.filter(id => ['timed', 'rep', 'urg', 'done'].includes(id)), [])
}
{
  const ts = [1, 2, 3, 4, 5].map(i => task({ id: 'a' + i, today: d(6), created: i }))
  eq('last day has nowhere later to go', spreadWeek(ts, TODAY, { capacityMin: 240 }), [])
}
{
  const ts = [1, 2, 3, 4, 5, 6, 7, 8].map(i => task({ id: 'a' + i, today: d(1), created: i }))
  const ml = spreadWeek(ts, TODAY, { capacityMin: 240 })
  const after = new Map(); for (const t of ts) after.set(t.id, t.today)
  for (const x of ml) after.set(x.id, x.to)
  const per = {}; for (const v of after.values()) per[v] = (per[v] || 0) + 60
  eq('every day ends within capacity when room exists', Object.values(per).every(v => v <= 240), true)
}

console.log(`weekPlan: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)

// deadline-only tasks never move
{
  const { isFlexible } = await import('../src/weekPlan.js')
  const assert = (await import('node:assert')).default
  assert.equal(isFlexible({ id: 1, due: '2026-12-07' }), false)
  assert.equal(isFlexible({ id: 2, today: '2026-12-07' }), true)
}
