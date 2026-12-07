// Pure: what the Android home-screen widget shows, from app data at time `now`.
// Next item on today's clock (else the top of today's list), goals on track, last night's sleep and
// up to 3 open habits as tappable rows (calmhabits://habit?id=… ticks one). Timed tasks already past don't come back as
// "next". Empty strings mean "hide that row".
import { agendaFor, nextUp, timedToday } from './agenda.js'
import { bucketOf, todayOrder } from './taskDates.js'
import { dayKey } from './store.js'
import { isDue, weekStartOf } from './habitStats.js'
import { goalStatus } from './goalEval.js'
import { countOn, goalOf } from './habitAmount.js'
import { fmtSleep, fmtTime, sleepFrom } from './sleepLog.js'

const HABIT_ROWS = 3

/** habits due on `today` (paused, rested and unscheduled ones aren't) */
const dueOn = (habits, habitDone, today, weekStart) => habits.filter(h => isDue(h, today, k => habitDone(h, k), { weekStart, today }))

/** row text: icon, name and, for amount habits, today's progress */
const rowLabel = (h, today) => { const g = goalOf(h); return `${h.icon ? h.icon + ' ' : ''}${h.name}${g ? ` ${countOn(h, today)}/${g.n}` : ''}` }

/** the habit a widget row tap should tick: due today and not done yet, else null (unknown, done, paused, rested) */
export function widgetHabit({ habits = [], habitDone, settings = {} }, id, today = dayKey()) {
  const h = id != null && habits.find(x => String(x.id) === String(id))
  return h && !habitDone(h, today) && dueOn([h], habitDone, today, weekStartOf(settings)).length ? h : null
}

/** toast after a widget tick: amount habits add one step */
export function tickText(h, today = dayKey()) {
  const g = goalOf(h), c = countOn(h, today) + 1
  return g && c < g.n ? `${h.name} ${c}/${g.n} ${g.unit}` : `${h.name} done`
}

function goalsLine(goals, habits, habitDone, base, today, weekStart) {
  let on = 0, of = 0
  for (const g of goals || []) {
    if (g.paused) continue
    const h = g.habitId && habits.find(x => x.id === g.habitId)
    const done = h && (k => habitDone(h, k))
    const ctx = h ? { ...base, habitDone: done, habitDue: k => done(k) || isDue(h, k, done, { weekStart, today: k }) } : base
    const s = goalStatus(g.rule, ctx, today).status
    if (s === 'na' || s === 'off') continue
    of++
    if (s === 'ok' || s === 'risk') on++
  }
  return of ? `Goals ${on}/${of} on track` : ''
}

export function widgetPayload(data, now = Date.now()) {
  const { tasks = [], habits = [], goals = [], sleep = {}, phone = {}, settings = {}, habitDone } = data
  const today = dayKey(new Date(now)), weekStart = weekStartOf(settings)
  const todayTasks = tasks.filter(t => !t.done && bucketOf(t, today) === 'today').sort(todayOrder(today))
  const up = nextUp(agendaFor({ tasks, today, focusLen: settings.focusLen || 25, now }), now)?.item
  const due = dueOn(habits, habitDone, today, weekStart)
  const open = due.filter(h => !habitDone(h, today))
  const ms = sleepFrom(sleep, today)
  const base = { days: phone.days || {}, apps: phone.apps || {}, overrides: phone.overrides || {}, native: true, now,
    sleepFor: k => sleepFrom(sleep, k), wakeFor: k => sleep?.[k]?.wake ?? null }
  return {
    minutes: Math.round(data.todayMinutes || 0), goal: settings.goal, streak: data.streak || 0, focus: Math.round(data.todayFocus || 0),
    screenMs: phone.days?.[today]?.totalMs || 0, habitsDone: due.length - open.length, habitsTotal: due.length,
    next: up ? up.title : todayTasks.find(t => !timedToday(t, today))?.title || '', tasksLeft: todayTasks.length,
    nextAt: up ? fmtTime(up.start) : '', nextEnd: up ? up.end : 0,
    goalsLine: goalsLine(goals, habits, habitDone, base, today, weekStart),
    sleepLine: ms ? `Slept ${fmtSleep(ms)}` : '',
    habitRows: open.slice(0, HABIT_ROWS).map(h => ({ id: h.id, label: rowLabel(h, today) })),
  }
}
