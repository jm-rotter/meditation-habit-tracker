import { digestText, goalPhrase, digestPlan, inQuiet, holdTime, holdAt, quietOf, replyTasks, DIGEST_ID } from '../src/digest.js'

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

eq('text: the example', digestText({ tasks: 3, firstAt: '09:00', habits: 2, sleptMs: 430 * 60000 }).body, '3 tasks, first at 9:00 · 2 habits due\nSlept 7h 10m')
eq('text: goal fills line two without sleep', digestText({ tasks: 3, habits: 2, goals: [win] }).body, '3 tasks · 2 habits due\nno Instagram until 11am')
eq('text: singular', digestText({ tasks: 1, habits: 1 }).body, '1 task · 1 habit due')
eq('text: zero parts dropped, nothing planned invites a reply', digestText({ tasks: 0, habits: 2 }).body, '2 habits due\nReply to plan your day')
eq('text: sleep line beats goals', digestText({ tasks: 2, sleptMs: 7 * 36e5, goals: [win] }).body, '2 tasks\nSlept 7h')
eq('text: empty day is calm and invites a reply', digestText({}).body, 'A clear day. Reply to plan your day')
eq('text: a planned day is not asked to reply', digestText({ tasks: 2, habits: 1, sleptMs: 7 * 36e5 }).body, '2 tasks · 1 habit due\nSlept 7h')
eq('text: at most two goals', digestText({ goals: [win, { kind: 'wake', before: '07:00' }, { kind: 'phoneDown', before: '22:00' }] }).body, 'no Instagram until 11am · up by 7am\nReply to plan your day')

// ---- quiet window (inferred) ----
const ctxNow = new Date(2026, 11, 6, 12, 0)
const night = (d, wh, bh) => ({ wake: new Date(2026, 11, d, wh, 0).getTime(), bed: new Date(2026, 11, d - 1, bh, 0).getTime(), ms: 7 * 36e5 })
const slp = { '2026-12-05': night(5, 7, 23), '2026-12-06': night(6, 7, 23) }
const qd = { from: '22:30', to: '07:00' }
const q = { from: '22:00', to: '07:00' }
eq('quietOf off', quietOf({ quiet: false }, { sleep: slp, now: ctxNow }), null)
eq('quietOf missing', quietOf({}), null)
eq('quietOf on, no data: defaults', quietOf({ quiet: true }, { now: ctxNow }), qd)
eq('quietOf on, from sleep', quietOf({ quiet: true }, { sleep: { '2026-12-06': night(6, 8, 0) }, now: ctxNow }), { from: '23:30', to: '08:00' })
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
  now, settings: { digest: true }, habitDone: (h, k) => !!done[h.id + k],
  habits: [{ id: 'a', name: 'Read', icon: 'x' }, { id: 'b', name: 'Gym', icon: 'x', schedule: { type: 'days', days: [1] } }],
  tasks: [{ id: 't1', title: 'A', due: '2026-12-06', time: '09:30' }, { id: 't2', title: 'B', due: '2026-12-07' }, { id: 't3', title: 'C', done: true, due: '2026-12-06' }, { id: 't4', title: 'D' }],
  goals: [{ id: 'g', text: 'x', rule: win }], sleep: {},
}
const plan = digestPlan(base)
eq('plan: 3 days', plan.length, 3)
eq('plan: ids start at 4102', plan.map(p => p.id), [4102, 4103, 4104])
eq('plan: DIGEST_ID', DIGEST_ID, 4102)
eq('plan: no data defaults to 7:30', plan[0].at.getTime(), new Date(2026, 11, 6, 7, 30).getTime())
eq('plan: today body', plan[0].body, '1 task, first at 9:30 · 1 habit due\nno Instagram until 11am')
eq('plan: Monday has both habits, t1 rolled over plus t2', plan[1].body, '2 tasks · 2 habits due\nno Instagram until 11am')
eq('plan: later day only daily habit, overdue still counts', plan[2].body, '2 tasks · 1 habit due\nno Instagram until 11am')
eq('off: nothing scheduled', digestPlan({ ...base, settings: { digest: false } }), [])
eq('off: missing setting', digestPlan({ ...base, settings: {} }), [])
const late = digestPlan({ ...base, now: new Date(2026, 11, 6, 9, 0) })
eq('after the time: starts tomorrow', [late[0].at.getDate(), late.length], [7, 3])
eq('done habit left out', digestPlan({ ...base, habitDone: () => true })[0].body.includes('habit'), false)
eq('paused goal left out', digestPlan({ ...base, goals: [{ id: 'g', rule: win, paused: true }] })[0].body, '1 task, first at 9:30 · 1 habit due')
eq('goal rest day left out', digestPlan({ ...base, goals: [{ id: 'g', rule: { ...win, days: [1] } }] })[0].body, '1 task, first at 9:30 · 1 habit due')
eq('goal on its day', digestPlan({ ...base, goals: [{ id: 'g', rule: { ...win, days: [1] } }] })[1].body.endsWith('until 11am'), true)
eq("today's brief reports last night's sleep", digestPlan({ ...base, goals: [], sleep: { '2026-12-06': { ms: 430 * 60000 } } })[0].body.split('\n')[1], 'Slept 7h 10m')
eq('empty stores', digestPlan({ now, settings: { digest: true }, habits: [], tasks: [], goals: undefined, sleep: undefined, habitDone: () => false })[0].body, 'A clear day. Reply to plan your day')

// ---- follows the wake time ----
const wakeAt = h => ({ '2026-12-05': night(5, h, 23), '2026-12-04': night(4, h, 23), '2026-12-03': night(3, h, 23) })
const early = digestPlan({ ...base, now: new Date(2026, 11, 6, 5, 0), sleep: wakeAt(6) })
const shifted = digestPlan({ ...base, now: new Date(2026, 11, 6, 5, 0), sleep: wakeAt(7) })
eq('plan: brief 10 min after the usual wake', [early[0].at.getHours(), early[0].at.getMinutes()], [6, 10])
eq('plan: wake an hour later moves the brief an hour', shifted[0].at.getTime() - early[0].at.getTime(), 36e5)

// ---- replying to the brief ----
const morning = new Date(2026, 11, 7, 6, 30) // Monday 6:30
const at = (h, m = 0) => new Date(2026, 11, 7, h, m)
const three = replyTasks('gym at 7, report, call mum', { now: morning, tasks: [] })
eq('reply: 3 items become 3 new tasks', three.add.map(t => t.title), ['Gym', 'Report', 'Call mum'])
eq('reply: all for today', three.add.map(t => t.due), ['2026-12-07', '2026-12-07', '2026-12-07'])
eq('reply: an item with a time keeps it', three.add[0].time, '07:00')
eq('reply: untimed ones are placed into free time at once, after the timed one', three.add.slice(1).map(t => t.time), ['08:00', '08:30'])
eq('reply: am/pm time', replyTasks('meeting 3pm', { now: morning }).add[0].time, '15:00')
eq('reply: a bare hour already past is this evening', replyTasks('gym at 7', { now: at(7, 40) }).add[0].time, '19:00')
eq('reply: an explicit am stays', replyTasks('gym at 7am', { now: at(7, 40) }).add[0].time, '07:00')
eq('reply: no evening shift when the evening has passed too', replyTasks('call at 9', { now: at(21, 30) }).add[0].time, '09:00')
eq('reply: no evening shift for a range', replyTasks('deep work 9-11', { now: at(9, 30) }).add[0], { title: 'Deep work', tags: [], urgent: false, important: false, repeat: null, due: '2026-12-07', time: '09:00', mins: 120 })
const parts = replyTasks('call mum after lunch, report this morning', { now: morning })
eq('reply: parts of the day are honoured', Object.fromEntries(parts.add.map(t => [t.title, t.time])), { Report: '08:00', 'Call mum': '13:00' })
eq('reply: a named day wins over today', replyTasks('dentist tomorrow at 9', { now: morning }).add[0].due, '2026-12-08')
eq('reply: a length becomes minutes', replyTasks('2h on the report', { now: morning }).add[0].mins, 120)
eq('reply: tags come through', replyTasks('buy milk #home', { now: morning }).add[0].tags, ['home'])
const open = [{ id: 'a', title: 'Call mum', due: '2026-12-07' }, { id: 'b', title: 'report', due: '2026-12-10' }, { id: 'c', title: 'Gym', done: true }, { id: 'd', title: 'Taxes' }]
const dup = replyTasks('gym at 7, report, call mum', { now: morning, tasks: open })
eq('reply: an open task with the same title is reused, not duplicated', dup.update.map(x => x.id).sort(), ['a', 'b'])
eq('reply: a done task is not reused', dup.add.map(t => t.title), ['Gym'])
eq('reply: a reused task gets a time today', dup.update.every(u => u.patch.time), true)
eq('reply: reused undated task with a time gets today and the time', replyTasks('taxes at 4pm', { now: morning, tasks: open }).update, [{ id: 'd', patch: { time: '16:00', due: '2026-12-07' } }])
eq('reply: same title ignores case and spaces', replyTasks('CALL  MUM', { now: morning, tasks: open }).update.map(x => x.id), ['a'])
const none = { add: [], update: [] }
eq('reply: empty text', replyTasks('', { now: morning, tasks: open }), none)
eq('reply: whitespace only', replyTasks('  \n , ', { now: morning, tasks: open }), none)
eq('reply: missing text', replyTasks(undefined, { now: morning }), none)

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
