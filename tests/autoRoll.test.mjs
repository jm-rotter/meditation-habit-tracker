import { rollMorning, reslotMissed, rollMessage } from '../src/autoRoll.js'
import { isStuck, recordSlips } from '../src/stuckTasks.js'
import { agendaFor } from '../src/agenda.js'

const TODAY = '2026-12-07' // a Monday
const d = n => { const x = new Date(2026, 11, 7 + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
let n = 0
const task = (o = {}) => ({ id: 't' + ++n, title: 'x', done: false, mins: 60, created: n, ...o })
const CAP = 240

// rollMorning
{
  const ts = [task({ today: d(-1) }), task({ today: TODAY }), task({ today: TODAY })]
  eq('under capacity: nothing moves', rollMorning(ts, TODAY, { capacityMin: CAP }), [])
}
{
  const a = task({ today: d(-1), important: true }), b = task({ today: d(-2) }), c = task({ today: d(-1) })
  const ts = [a, b, c, task({ today: TODAY }), task({ today: TODAY })] // 5 x 60 = 300 > 240
  const r = rollMorning(ts, TODAY, { capacityMin: CAP })
  eq('over capacity: lowest priority leftovers move to tomorrow, newest first', r.map(m => [m.id, m.patch.today]), [[c.id, d(1)]])
  eq('rolled task keeps the day it slipped on', r[0].patch.slipDays, [d(-1)])
}
{
  const ts = [task({ today: d(-1), due: d(3) }), task({ today: d(-1), time: '09:00' }), task({ today: d(-1), urgent: true }), task({ today: d(-1), repeat: { every: 'day' } }),
    task({ today: d(-1) }), task({ today: d(-1) }), task({ today: d(-1) })]
  const r = rollMorning(ts, TODAY, { capacityMin: 120 })
  eq('deadline, timed, urgent and repeating tasks never move', r.every(m => ['t' + (n - 2), 't' + (n - 1), 't' + n].includes(m.id)), true)
}
{
  const ts = [task({ due: d(-3) }), task({ today: d(-1) }), task({ today: d(-1) })]
  eq('an overdue deadline is never moved', rollMorning(ts, TODAY, { capacityMin: 60 }).map(m => m.id).includes(ts[0].id), false)
}
{
  const a = task({ today: d(-1) })
  const ts = [a, task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY }), task({ today: d(1), mins: 200 })]
  const r = rollMorning(ts, TODAY, { capacityMin: CAP })
  eq('skips a full day, takes the next with room', r.map(m => m.patch.today), [d(2)])
}
{
  const ts = [task({ today: d(-1) }), task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY })]
  for (let i = 1; i < 7; i++) ts.push(task({ today: d(i), mins: 240 }))
  eq('a full week: the task stays', rollMorning(ts, TODAY, { capacityMin: CAP }), [])
}
{
  const ts = [task({ today: d(-1) }), task({ today: d(-1) })].concat([task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY })])
  const r = rollMorning(ts, TODAY, { capacityMin: CAP })
  eq('stops once today fits', r.length, 1)
}
{
  const t = task({ today: d(-1), slipDays: [d(-3), d(-2)] }), ts = [t, task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY }), task({ today: TODAY })]
  const r = rollMorning(ts, TODAY, { capacityMin: CAP })
  const back = { ...t, ...r[0].patch, today: TODAY } // it arrives on a later day
  eq('rolled 3 times: the stuck card still shows when it comes back', [r[0].id === t.id, isStuck(back, TODAY)], [true, true])
  eq('recordSlips has nothing left to add for a rolled task', recordSlips([{ ...t, ...r[0].patch }], TODAY), [])
}
eq('message names the days', rollMessage([{ title: 'a', patch: { today: d(2) } }, { title: 'b', patch: { today: d(3) } }], TODAY), 'Moved 2 tasks to Wed and Thu')
eq('message for one task', rollMessage([{ title: 'Pay rent', patch: { today: d(1) } }], TODAY), 'Pay rent moved to tomorrow')

// reslotMissed
const at = (h, m) => new Date(2026, 11, 7, h, m).getTime()
const call = (now, ts, opts) => reslotMissed(ts, agendaFor({ tasks: ts, today: TODAY, now }), now, opts)
{
  const t = task({ due: TODAY, time: '15:30', mins: 30 })
  eq('at 15:59 a 15:30 task is not missed yet', call(at(15, 59), [t]), [])
  const r = call(at(16, 1), [t])
  eq('at 16:01 it moves to the next free slot', r.map(m => [m.id, m.patch.time]), [[t.id, '16:30']])
}
{
  const t = task({ due: TODAY, time: '15:30', mins: 30 }), b = task({ due: TODAY, time: '16:30', mins: 60 })
  eq('the slot skips other timed tasks', call(at(16, 5), [t, b]).map(m => m.patch.time), ['17:30'])
}
{
  const t = task({ due: TODAY, time: '21:00', mins: 30 })
  eq('nothing left before 22:00: time cleared', call(at(21, 45), [t]).map(m => m.patch.time), [null])
}
{
  const t = task({ due: TODAY, time: '10:00', done: true }), u = task({ due: d(1), time: '10:00' }), v = task({ today: TODAY })
  eq('done, future and untimed tasks are left alone', call(at(18, 0), [t, u, v]), [])
}
{
  const t = task({ due: TODAY, time: '15:30', mins: 30 })
  eq('once per task per day', call(at(16, 5), [t], { skip: { [t.id]: TODAY } }), [])
  const a = task({ due: TODAY, time: '14:00', mins: 30 }), b = task({ due: TODAY, time: '14:00', mins: 30 })
  eq('two missed tasks get different slots', call(at(16, 5), [a, b]).map(m => m.patch.time), ['16:30', '17:00'])
}
{
  const t = task({ due: TODAY, time: '09:00', mins: 30, repeat: 'daily' })
  eq('repeating timed tasks keep their time', call(at(11, 0), [t]), [])
}
console.log(`${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
