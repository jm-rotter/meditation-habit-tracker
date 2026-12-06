import {
  planDay, rankTasks, userPlanned, plannedForYou, shouldOffer, freezePlan, livePicks,
  keepPatches, undoPatches, startedSince, showKept, summaryLine, explainPrompt, cleanSentence,
} from '../src/plannedForYou.js'

const TODAY = '2026-12-07', YDAY = '2026-12-06', TMR = '2026-12-08'
const at = (hm, d = 7) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, d, h, m).getTime() }
let fail = 0, n = 0
function eq(name, got, want) {
  n++
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const T = (id, extra = {}) => ({ id, title: id, done: false, created: 1, ...extra })
const H = (id, extra = {}) => ({ id, name: id, icon: '•', done: {}, created: at('08:00', 1), ...extra })
const D = (o = {}) => ({ tasks: [], focus: [], sessions: [], habits: [], habitDone: (h, k) => !!h.done[k], goals: [], settings: {}, ...o })
const ids = l => l.map(x => x.id)

// day boundary: a plan day starts at 4am
eq('03:59 is still last night: no plan day', planDay(at('03:59')), null)
eq('04:00 starts the plan day', planDay(at('04:00')), TODAY)
eq('23:30 is the same plan day', planDay(at('23:30')), TODAY)
eq('just after midnight: no plan day', planDay(at('00:10', 8)), null)

// ranking: overdue and important first, max 3
{
  const tasks = [T('plain'), T('imp', { important: true }), T('late', { due: YDAY }), T('dueT', { due: TODAY }), T('both', { urgent: true, important: true })]
  eq('rank: overdue, due today, do first, important, rest', ids(rankTasks(tasks, TODAY)), ['late', 'dueT', 'both', 'imp', 'plain'])
}
eq('rank: done tasks are never picked', ids(rankTasks([T('a', { done: true, due: TODAY })], TODAY)), [])
eq('rank: tasks planned for a later day stay there', ids(rankTasks([T('a', { today: TMR })], TODAY)), [])
eq('rank: far-off unimportant due date is skipped', ids(rankTasks([T('a', { due: '2026-12-30' })], TODAY)), [])
eq('rank: far-off important task is a candidate', ids(rankTasks([T('a', { due: '2026-12-30', important: true })], TODAY)), ['a'])
eq('rank: a stale plan from yesterday counts as overdue', rankTasks([T('p'), T('s', { today: YDAY })], TODAY).map(x => [x.id, x.why]), [['s', 'overdue'], ['p', null]])
eq('rank: tasks already on today’s clock are not re-placed', ids(rankTasks([T('m', { due: TODAY, time: '10:00' })], TODAY)), [])
eq('rank: a future appointment keeps its own time', ids(rankTasks([T('a', { due: TMR, time: '15:00' })], TODAY)), [])
eq('rank: why labels', rankTasks([T('l', { due: YDAY }), T('d', { due: TODAY }), T('i', { important: true })], TODAY).map(x => x.why), ['overdue', 'due', 'important'])

// the user's own plan wins
eq('userPlanned: nothing planned', userPlanned(D({ tasks: [T('a')] }), TODAY), false)
eq('userPlanned: a task planned for today', userPlanned(D({ tasks: [T('a', { today: TODAY })] }), TODAY), true)
eq('userPlanned: done planned task still counts as planned', userPlanned(D({ tasks: [T('a', { today: TODAY, done: true })] }), TODAY), true)
eq('userPlanned: skipped "Plan your day" today', userPlanned(D({ settings: { taskPlanSkip: TODAY } }), TODAY), true)
eq('userPlanned: yesterday’s skip does not count', userPlanned(D({ settings: { taskPlanSkip: YDAY } }), TODAY), false)
eq('userPlanned: day already shut down', userPlanned(D({ settings: { taskShutdown: TODAY } }), TODAY), true)

// the plan
{
  const data = D({
    tasks: [T('a', { due: YDAY }), T('b', { important: true }), T('c'), T('d'), T('meet', { due: TODAY, time: '09:00', est: 2 })],
    habits: [H('walk'), H('read', { done: { [TODAY]: 1 } }), H('gym', { schedule: { type: 'days', days: [2] } })],
    goals: [{ id: 'g1', title: 'No Instagram before 11', status: 'ok' }, { id: 'g2', title: 'Sleep 8h', status: 'na' }, { id: 'g3', title: 'Under 1h YouTube', status: 'risk' }, { id: 'g4', title: 'Paused', status: 'broken', paused: true }],
  })
  const p = plannedForYou(data, at('08:00'))
  eq('plan: up to 3 tasks, overdue and important first', ids(p.tasks), ['a', 'b', 'c'])
  eq('plan: blocks go into free time around the meeting', p.tasks.map(t => t.time), ['08:00', '10:00', '10:45'])
  eq('plan: habits due and not done yet', ids(p.habits), ['walk'])
  eq('plan: goals to watch (tracked, active, at risk first)', ids(p.goals), ['g3', 'g1'])
  eq('plan: day key', p.day, TODAY)
}
eq('plan: before 4am there is no plan', plannedForYou(D({ tasks: [T('a')] }), at('02:00')), null)
eq('plan: empty data is empty, not an error', plannedForYou(D(), at('08:00')), { day: TODAY, tasks: [], habits: [], goals: [], empty: true })
eq('plan: old data without stores still works', plannedForYou({}, at('08:00')).empty, true)
eq('plan: all done means nothing to plan', plannedForYou(D({ tasks: [T('a', { done: true })], habits: [H('h', { done: { [TODAY]: 1 } })] }), at('08:00')).empty, true)
{
  const p = plannedForYou(D({ tasks: [T('a'), T('b')] }), at('21:40'))
  eq('plan: late evening tasks with no room keep no time', p.tasks.map(t => t.time), [null, null])
}
eq('plan: weekly habit already met this week is not due', ids(plannedForYou(D({ habits: [H('w', { schedule: { type: 'weekly', count: 1 }, done: { [YDAY]: 1 } })], settings: { weekStartsMonday: false } }), at('08:00')).habits), [])

// offering it once a day
{
  const data = D({ tasks: [T('a', { due: TODAY })] })
  eq('offer: first open after 4am', shouldOffer(undefined, data, at('07:00')), true)
  eq('offer: not before 4am', shouldOffer(undefined, data, at('03:00')), false)
  eq('offer: still open today', shouldOffer({ day: TODAY, status: 'open', ids: ['a'] }, data, at('09:00')), true)
  eq('offer: kept today', shouldOffer({ day: TODAY, status: 'kept' }, data, at('09:00')), false)
  eq('offer: dismissed today', shouldOffer({ day: TODAY, status: 'dismissed' }, data, at('09:00')), false)
  eq('offer: nothing was plannable at first open today', shouldOffer({ day: TODAY, status: 'empty' }, data, at('09:00')), false)
  eq('offer: yesterday’s decision does not carry over', shouldOffer({ day: YDAY, status: 'kept' }, data, at('09:00')), true)
  eq('offer: not when the user planned the day', shouldOffer(undefined, D({ tasks: [T('a', { today: TODAY })] }), at('07:00')), false)
  eq('offer: an open card hides once the user plans themselves', shouldOffer({ day: TODAY, status: 'open', ids: ['a'] }, D({ tasks: [T('a', { due: TODAY }), T('b', { today: TODAY })] }), at('09:00')), false)
  eq('offer: an open card hides when all its tasks are done', shouldOffer({ day: TODAY, status: 'open', ids: ['a'] }, D({ tasks: [T('a', { done: true }), T('b')] }), at('09:00')), false)
  eq('offer: nothing to plan', shouldOffer(undefined, D(), at('07:00')), false)
}

// freezing: picks don't reshuffle while the card is open
{
  const p = plannedForYou(D({ tasks: [T('a', { due: TODAY })] }), at('07:00'))
  eq('freeze: stores day, ids and time', freezePlan(p, at('07:00')), { day: TODAY, status: 'open', ids: ['a'], at: at('07:00') })
  eq('freeze: nothing plannable -> empty', freezePlan(plannedForYou(D(), at('07:00')), at('07:00')).status, 'empty')
  const tasks = [T('a', { due: TODAY }), T('b', { due: YDAY }), T('c', { done: true }), T('d', { due: TODAY, time: '11:00' })]
  eq('live picks keep the frozen order and skip done/removed/scheduled ones', ids(livePicks({ ids: ['a', 'c', 'gone', 'd'] }, tasks, TODAY)), ['a'])
  const fresh = plannedForYou(D({ tasks: [T('new', { due: YDAY }), ...tasks] }), at('09:00'), { day: TODAY, status: 'open', ids: ['a'] })
  eq('plan with frozen ids: a newer overdue task does not reshuffle it', ids(fresh.tasks), ['a'])
}

// keep and undo
{
  const tasks = [T('u'), T('d', { due: TODAY }), T('l', { due: YDAY, repeat: { every: 'day' } }), T('x')]
  const picks = [{ id: 'u', time: '09:00' }, { id: 'd', time: '10:00' }, { id: 'l', time: '11:00' }, { id: 'x', time: null }]
  eq('keep: timed patches via schedulePatch, untimed ones planned for today', keepPatches(tasks, picks, TODAY), [
    { id: 'u', patch: { time: '09:00', due: TODAY, today: TODAY } },
    { id: 'd', patch: { time: '10:00', today: TODAY } },
    { id: 'l', patch: { time: '11:00', today: TODAY } },
    { id: 'x', patch: { today: TODAY } },
  ])
  eq('undo: puts back only the fields Keep changed', undoPatches(tasks, keepPatches(tasks, picks, TODAY)), [
    { id: 'u', patch: { time: null, due: null, today: null } },
    { id: 'd', patch: { time: null, today: null } },
    { id: 'l', patch: { time: null, today: null } },
    { id: 'x', patch: { today: null } },
  ])
  eq('undo: keeps the old values it overwrote', undoPatches([T('o', { time: '07:00', today: YDAY })], [{ id: 'o', patch: { time: '09:00', today: TODAY } }]), [{ id: 'o', patch: { time: '07:00', today: YDAY } }])
}

// auto-keep when the user starts working
{
  const since = at('07:00')
  eq('started: nothing yet', startedSince(D(), since, ['a','r']), false)
  eq('started: a focus round after the plan appeared', startedSince(D({ focus: [{ ts: at('07:30'), minutes: 25, taskId: 'a' }] }), since, ['a','r']), true)
  eq('started: focus before the plan appeared does not count', startedSince(D({ focus: [{ ts: at('06:30'), minutes: 25, taskId: 'a' }] }), since, ['a','r']), false)
  eq('started: a task checked off after the plan appeared', startedSince(D({ tasks: [T('a', { done: true, doneAt: at('07:10') })] }), since, ['a','r']), true)
  eq('started: an unplanned task or round does not count', startedSince(D({ focus: [{ ts: at('07:30'), taskId: 'z' }], tasks: [T('z', { done: true, doneAt: at('07:10') })] }), since, ['a']), false)
  eq('started: a repeating task completion counts too', startedSince(D({ tasks: [T('r', { completions: [at('07:20')] })] }), since, ['a','r']), true)
}

// kept line
eq('kept line: shows for 2 hours after Keep', showKept({ day: TODAY, status: 'kept', keptAt: at('08:00') }, at('09:59')), true)
eq('kept line: gone after 2 hours', showKept({ day: TODAY, status: 'kept', keptAt: at('08:00') }, at('10:01')), false)
eq('kept line: quiet auto-keep shows nothing', showKept({ day: TODAY, status: 'kept', keptAt: at('08:00'), auto: true }, at('08:10')), false)
eq('kept line: not on another day', showKept({ day: YDAY, status: 'kept', keptAt: at('23:00', 6) }, at('00:30')), false)

// words
eq('summary: tasks, habits and goals', summaryLine({ tasks: [{ time: '09:00' }, { time: null }], habits: [1, 2], goals: [1] }), '1 task placed, 1 for later today · 2 habits due · 1 goal to watch')
eq('summary: all timed', summaryLine({ tasks: [{ time: '09:00' }, { time: '10:00' }], habits: [], goals: [] }), '2 tasks placed in your free time')
eq('summary: none fit on the clock', summaryLine({ tasks: [{ time: null }], habits: [1], goals: [] }), '1 task for later today · 1 habit due')
{
  const pr = explainPrompt({ tasks: [{ title: 'Report', time: '09:00', why: 'overdue' }], habits: [{ name: 'Walk' }], goals: [{ title: 'Sleep 8h', status: 'ok' }] })
  eq('prompt: mentions the tasks, habits and goals', ['Report', '09:00', 'overdue', 'Walk', 'Sleep 8h'].every(s => pr.prompt.includes(s)), true)
  eq('prompt: asks for one sentence', /one short sentence/i.test(pr.prompt), true)
}
eq('clean: first sentence only', cleanSentence('Overdue work first, then a walk. Also more.'), 'Overdue work first, then a walk.')
eq('clean: strips quotes and markdown', cleanSentence('"**Start with the report** while you are fresh."'), 'Start with the report while you are fresh.')
eq('clean: wrong script is dropped', cleanSentence('先做报告。'), '')
eq('clean: empty input', cleanSentence(''), '')
eq('clean: long text is cut at a word', cleanSentence('word '.repeat(60)).length <= 141, true)

// calendar events (toAgendaItems output) are busy time: a 10:00-11:00 meeting is never planned over
{
  const ev = { kind: 'event', id: 'e-1', title: 'Meeting', start: at('10:00'), end: at('11:00'), allDay: false }
  const p = plannedForYou(D({ tasks: [T('a'), T('b'), T('c')], events: [ev] }), at('09:50'))
  eq('plan: placed around a calendar event', p.tasks.filter(t => t.start != null && t.start < ev.end && ev.start < t.end), [])
  eq('plan: first pick waits for the event', p.tasks[0].time, '11:15')
}


if (fail) { console.log(`${fail} of ${n} failed`); process.exit(1) }
console.log(`plannedForYou ${n} passed`)
