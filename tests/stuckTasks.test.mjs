import { isStuck, parseSteps, pickStuck, recordSlips, stepsFor, stepsPrompt, waitingDays } from '../src/stuckTasks.js'

const TODAY = '2026-12-10'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const T = (o = {}) => ({ id: 'a', title: 'Write report', done: false, created: 1, ...o })

eq('overdue 5 days is stuck', isStuck(T({ due: '2026-12-05' }), TODAY), true)
eq('overdue 4 days is not', isStuck(T({ due: '2026-12-06' }), TODAY), false)
eq('3 slip days is stuck', isStuck(T({ slipDays: ['2026-12-05', '2026-12-07', '2026-12-09'], today: '2026-12-09' }), TODAY), true)
const S3 = ['2026-12-05', '2026-12-07', '2026-12-09']
eq('someday (no plan, no due) is not stuck despite slips', isStuck(T({ slipDays: S3, due: null, today: null }), TODAY), false)
eq('rescheduled to next week is not stuck', isStuck(T({ slipDays: S3, today: '2026-12-15' }), TODAY), false)
eq('still planned today with slips is stuck', isStuck(T({ slipDays: S3, today: TODAY }), TODAY), true)
eq('waiting ignores slips of a parked task', waitingDays(T({ slipDays: S3, today: '2026-12-15' }), TODAY), 0)
eq('2 slip days is not', isStuck(T({ slipDays: ['2026-12-07', '2026-12-09'] }), TODAY), false)
eq('no due date, no slips', isStuck(T(), TODAY), false)
eq('repeating never stuck', isStuck(T({ due: '2026-11-01', repeat: { every: 'day' }, slipDays: ['a', 'b', 'c'] }), TODAY), false)
eq('done never stuck', isStuck(T({ due: '2026-11-01', done: true }), TODAY), false)
eq('waiting from overdue', waitingDays(T({ due: '2026-12-01' }), TODAY), 9)
eq('waiting from first slip', waitingDays(T({ slipDays: ['2026-12-05', '2026-12-07', '2026-12-09'], today: '2026-12-09' }), TODAY), 5)

eq('recordSlips appends yesterday plan', recordSlips([T({ today: '2026-12-09' })], TODAY), [{ id: 'a', patch: { slipDays: ['2026-12-09'] } }])
eq('recordSlips keeps old days', recordSlips([T({ today: '2026-12-09', slipDays: ['2026-12-08'] })], TODAY)[0].patch.slipDays, ['2026-12-08', '2026-12-09'])
eq('recordSlips no duplicate', recordSlips([T({ today: '2026-12-09', slipDays: ['2026-12-09'] })], TODAY), [])
eq('recordSlips ignores today plan', recordSlips([T({ today: TODAY })], TODAY), [])
eq('recordSlips ignores done and repeating', recordSlips([T({ today: '2026-12-09', done: true }), T({ id: 'b', today: '2026-12-09', repeat: { every: 'day' } })], TODAY), [])

const a = T({ id: 'a', due: '2026-12-01' }), b = T({ id: 'b', title: 'Old', due: '2026-11-20' }), c = T({ id: 'c' })
eq('pickStuck picks the longest waiting', pickStuck([a, b, c], TODAY, {})?.id, 'b')
eq('pickStuck skips hidden', pickStuck([a, b, c], TODAY, { b: '2026-12-15' })?.id, 'a')
eq('hidden expires', pickStuck([a, b], TODAY, { b: '2026-12-10' })?.id, 'b')
eq('pickStuck none', pickStuck([c], TODAY, {}), null)
eq('pickStuck undefined hidden', pickStuck([a], TODAY)?.id, 'a')

eq('stepsFor gives 3', stepsFor('x').length, 3)
eq('stepsFor first', stepsFor('x')[0], 'Open it and spend 10 minutes')
eq('stepsPrompt mentions title', stepsPrompt('Write report').prompt.includes('Write report'), true)
eq('parseSteps bullets and numbers', parseSteps('1. Open the doc\n- Draft intro\n* Send it'), ['Open the doc', 'Draft intro', 'Send it'])
eq('parseSteps caps at 3', parseSteps('a\nb\nc\nd').length, 3)
eq('parseSteps too few -> null', parseSteps('only one'), null)
eq('parseSteps trims long', parseSteps('x'.repeat(100) + '\nb\nc')[0].length, 60)

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
