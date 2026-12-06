import { digestText, goalPhrase, digestPlan, inQuiet, holdTime, holdAt, quietOf, DIGEST_ID } from '../src/digest.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

// ---- wording ----
const win = { kind: 'appWindow', apps: ['Instagram'], before: '11:00', after: null, days: null }
eq('goal: no app until time', goalPhrase(win), 'no Instagram until 11am')
eq('goal: minutes in time', goalPhrase({ ...win, before: '22:30', apps: ['X', 'Reddit'] }), 'no X and Reddit until 10:30pm')
eq('goal: after', goalPhrase({ kind: 'appWindow', apps: ['TikTok'], before: null, after: '21:00' }), 'no TikTok after 9pm')
eq('goal: zero limit', goalPhrase({ kind: 'appLimit', apps: ['Reddit'], minutes: 0 }), 'no Reddit')
eq('goal: limit', goalPhrase({ kind: 'appLimit', apps: ['YouTube'], minutes: 45 }), 'YouTube under 45m')
eq('goal: category lowercased', goalPhrase({ kind: 'appLimit', apps: ['Social media'], minutes: 0 }), 'no social media')
eq('goal: phone down', goalPhrase({ kind: 'phoneDown', apps: [], before: '22:30' }), 'phone down by 10:30pm')
eq('goal: wake', goalPhrase({ kind: 'wake', before: '07:00' }), 'up by 7am')
eq('goal: habit goals are counted as habits', goalPhrase({ kind: 'habit', name: 'Read' }), '')

eq('text: the example', digestText({ tasks: 3, habits: 2, goals: [win] }).body, '3 tasks · 2 habits · no Instagram until 11am')
eq('text: singular', digestText({ tasks: 1, habits: 1 }).body, '1 task · 1 habit')
eq('text: zero parts dropped', digestText({ tasks: 0, habits: 2 }).body, '2 habits')
eq('text: sleep check-in', digestText({ tasks: 2, habits: 0, checkin: true }).body, '2 tasks · log last night’s sleep')
eq('text: empty day is calm', digestText({}).body, 'A clear day. A few quiet minutes are waiting.')
eq('text: at most two goals', digestText({ goals: [win, { kind: 'wake', before: '07:00' }, { kind: 'phoneDown', before: '22:00' }] }).body, 'no Instagram until 11am · up by 7am')

// ---- quiet hours ----
const q = { from: '22:00', to: '07:00' }
eq('quietOf off', quietOf({ quiet: false, quietFrom: '22:00', quietTo: '07:00' }), null)
eq('quietOf missing (old backup)', quietOf({}), null)
eq('quietOf on', quietOf({ quiet: true, quietFrom: '23:00', quietTo: '06:30' }), { from: '23:00', to: '06:30' })
eq('quietOf defaults times', quietOf({ quiet: true }), { from: '22:00', to: '07:00' })
eq('inQuiet late evening', inQuiet('23:15', q), true)
eq('inQuiet at start', inQuiet('22:00', q), true)
eq('inQuiet early morning', inQuiet('06:59', q), true)
eq('inQuiet at end is awake', inQuiet('07:00', q), false)
eq('inQuiet midday', inQuiet('12:00', q), false)
eq('inQuiet same-day window', inQuiet('13:30', { from: '13:00', to: '15:00' }), true)
eq('inQuiet null', inQuiet('23:00', null), false)
eq('inQuiet empty window', inQuiet('23:00', { from: '08:00', to: '08:00' }), false)
eq('holdTime outside', holdTime('09:00', q), { hm: '09:00', dayShift: 0 })
eq('holdTime late evening goes to next morning', holdTime('23:00', q), { hm: '07:00', dayShift: 1 })
eq('holdTime after midnight same day', holdTime('03:00', q), { hm: '07:00', dayShift: 0 })
eq('holdTime null', holdTime('23:00', null), { hm: '23:00', dayShift: 0 })
eq('holdAt moves a Date', holdAt(new Date(2026, 11, 6, 23, 30), q).getTime(), new Date(2026, 11, 7, 7, 0).getTime())
eq('holdAt after midnight', holdAt(new Date(2026, 11, 7, 2, 0), q).getTime(), new Date(2026, 11, 7, 7, 0).getTime())
eq('holdAt untouched', holdAt(new Date(2026, 11, 6, 12, 0), q).getTime(), new Date(2026, 11, 6, 12, 0).getTime())

// ---- the schedule ----
const now = new Date(2026, 11, 6, 7, 0) // Sunday 7:00
const done = {}
const base = {
  now, settings: { digest: true, digestTime: '08:00' }, habitDone: (h, k) => !!done[h.id + k],
  habits: [{ id: 'a', name: 'Read', icon: 'x' }, { id: 'b', name: 'Gym', icon: 'x', schedule: { type: 'days', days: [1] } }],
  tasks: [{ id: 't1', title: 'A', due: '2026-12-06' }, { id: 't2', title: 'B', due: '2026-12-07' }, { id: 't3', title: 'C', done: true, due: '2026-12-06' }, { id: 't4', title: 'D' }],
  goals: [{ id: 'g', text: 'x', rule: win }], sleep: {},
}
const plan = digestPlan(base)
eq('plan: 7 days', plan.length, 7)
eq('plan: ids start at 4102', plan.map(p => p.id), [4102, 4103, 4104, 4105, 4106, 4107, 4108])
eq('plan: DIGEST_ID', DIGEST_ID, 4102)
eq('plan: first is today at 8:00', plan[0].at.getTime(), new Date(2026, 11, 6, 8, 0).getTime())
eq('plan: today body', plan[0].body, '1 task · 1 habit · no Instagram until 11am')
eq('plan: Monday has both habits, t1 rolled over plus t2', plan[1].body, '2 tasks · 2 habits · no Instagram until 11am')
eq('plan: later day only daily habit, overdue still counts', plan[2].body, '2 tasks · 1 habit · no Instagram until 11am')
eq('off: nothing scheduled', digestPlan({ ...base, settings: { digest: false } }), [])
eq('off: missing setting (old backup)', digestPlan({ ...base, settings: {} }), [])
const late = digestPlan({ ...base, now: new Date(2026, 11, 6, 9, 0) })
eq('after the time: starts tomorrow', [late[0].at.getDate(), late.length], [7, 7])
eq('done habit left out', digestPlan({ ...base, habitDone: () => true })[0].body.includes('habit'), false)
eq('paused goal left out', digestPlan({ ...base, goals: [{ id: 'g', rule: win, paused: true }] })[0].body, '1 task · 1 habit')
eq('goal rest day left out', digestPlan({ ...base, goals: [{ id: 'g', rule: { ...win, days: [1] } }] })[0].body, '1 task · 1 habit')
eq('goal on its day', digestPlan({ ...base, goals: [{ id: 'g', rule: { ...win, days: [1] } }] })[1].body.endsWith('until 11am'), true)
eq('sleep check-in once sleep is tracked', digestPlan({ ...base, goals: [], sleep: { '2026-12-05': { ms: 1 } } })[0].body.includes('sleep'), true)
eq('no check-in when never used', digestPlan({ ...base, goals: [] })[0].body.includes('sleep'), false)
eq('no check-in if already logged', digestPlan({ ...base, goals: [], sleep: { '2026-12-06': { ms: 1 } } })[0].body.includes('sleep'), false)
eq('bad time falls back to 8:00', digestPlan({ ...base, settings: { digest: true, digestTime: 'x' } })[0].at.getHours(), 8)
eq('empty stores', digestPlan({ now, settings: { digest: true }, habits: [], tasks: [], goals: undefined, sleep: undefined, habitDone: () => false })[0].body, 'A clear day. A few quiet minutes are waiting.')

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
