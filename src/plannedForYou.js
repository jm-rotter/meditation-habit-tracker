// "Planned for you" (pure, no React): on the first open of the day (after 4am) pick up to 3 tasks,
// place them in free time with autoPlan/agendaFor, and list habits due and goals to watch.
// Daily state lives in settings.dayPlan: { day, status: 'open'|'kept'|'dismissed'|'empty', ids, at, keptAt?, auto?, undo? }.
import { completionsOf, keyOf, plusDays } from './taskDates.js'
import { agendaFor, schedulePatch, timedToday } from './agenda.js'
import { autoPlan } from './autoPlan.js'
import { isDue, weekStartOf } from './habitStats.js'
import { DAY_END_HOUR } from './planLoad.js'

export const DAY_START_HOUR = 4
export const MAX_TASKS = 3, MAX_GOALS = 2, KEPT_MS = 2 * 3600000
const HM = /^\d{1,2}:\d{2}$/
const GOAL_ORDER = { broken: 0, risk: 1, ok: 2 }
const NON_LATIN = /[Ѐ-ӿ֐-ۿ぀-ヿ㐀-鿿가-힯豈-﫿]/ // same check as ai.js wrongScript (ai.js needs React)

/** the day a plan is for: today's key from 4am on, null in the small hours (still last night) */
export const planDay = (now = Date.now()) => { const d = new Date(now); return d.getHours() < DAY_START_HOUR ? null : keyOf(d) }

const whyOf = (t, today) =>
  (t.due && t.due < today) || (t.today && t.today < today) ? 'overdue' : t.due === today ? 'due' : t.important ? 'important' : null
const rankOf = (t, today, week) => {
  const w = whyOf(t, today)
  return w === 'overdue' ? 0 : w === 'due' ? 1 : t.urgent && t.important ? 2 : t.important ? 3 : t.due && t.due <= week ? 4 : 5
}

/** open tasks worth planning today, best first, as [{ ...task, why }]: overdue, due today, Do first, important, due this week, rest */
export function rankTasks(tasks = [], today) {
  const week = plusDays(today, 7)
  return tasks.filter(t => !t.done && !(t.today && t.today > today) && !(t.due && t.due > week && !t.important) &&
    !timedToday(t, today) && !(HM.test(t.time || '') && t.due && t.due > today))
    .map(t => [rankOf(t, today, week), t])
    .sort((a, b) => a[0] - b[0] || (a[1].due || '9').localeCompare(b[1].due || '9') || (a[1].created || 0) - (b[1].created || 0))
    .map(([, t]) => ({ ...t, why: whyOf(t, today) }))
}

/** has the user made today's plan themselves (Plan your day, skipped it, or closed the day)? */
export const userPlanned = (data = {}, today) => {
  const s = data.settings || {}
  return s.taskPlanSkip === today || s.taskShutdown === today || (data.tasks || []).some(t => t.today === today)
}

/** the frozen picks that still make sense: in their order, open, not already on today's clock */
export const livePicks = (state, tasks = [], today) =>
  (state?.ids || []).map(id => tasks.find(t => t.id === id)).filter(t => t && !t.done && !timedToday(t, today))

/**
 * plannedForYou(data, now, frozen?) -> { day, tasks: [{ id, title, time, start, end, why }], habits, goals, empty } | null
 * data: { tasks, focus, sessions, events (calendar.js toAgendaItems), habits, habitDone(h, k), goals: [{ id, title, status, paused }], settings }.
 * With `frozen` (today's open state) the same tasks are kept; only their times follow the clock.
 */
export function plannedForYou(data = {}, now = Date.now(), frozen = null) {
  const day = planDay(now)
  if (!day) return null
  const { tasks = [], focus = [], sessions = [], events = [], habits = [], goals = [], settings = {} } = data
  const done = data.habitDone || ((h, k) => !!h.done?.[k])
  const focusLen = settings.focusLen || 25
  const picks = frozen?.day === day ? livePicks(frozen, tasks, day).map(t => ({ ...t, why: whyOf(t, day) })) : rankTasks(tasks, day).slice(0, MAX_TASKS)
  const items = agendaFor({ tasks, focus, sessions, events, today: day, focusLen, now })
  const { placed } = autoPlan({ tasks: picks, items, today: day, now, focusLen, endHour: DAY_END_HOUR })
  const out = picks.map(t => { const p = placed.find(x => x.id === t.id); return { id: t.id, title: t.title, time: p?.time || null, start: p?.start ?? null, end: p?.end ?? null, why: t.why } })
    .sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity))
  const ws = weekStartOf(settings)
  const due = habits.filter(h => isDue(h, day, k => done(h, k), { weekStart: ws }) && !done(h, day)).map(h => ({ id: h.id, name: h.name, icon: h.icon }))
  const watch = goals.filter(g => !g.paused && g.status in GOAL_ORDER).sort((a, b) => GOAL_ORDER[a.status] - GOAL_ORDER[b.status])
    .slice(0, MAX_GOALS).map(g => ({ id: g.id, title: g.title, status: g.status }))
  return { day, tasks: out, habits: due, goals: watch, empty: !out.length && !due.length && !watch.length }
}

/** show the card? Today's plan is still undecided, the user hasn't planned themselves, and tasks remain */
export function shouldOffer(state, data = {}, now = Date.now()) {
  const day = planDay(now)
  if (!day || (state?.day === day && state.status !== 'open') || userPlanned(data, day)) return false
  return plannedForYou(data, now, state)?.tasks.length > 0
}

/** today's state when the card first appears: the picks are frozen so they never reshuffle */
export const freezePlan = (plan, now = Date.now()) => ({ day: plan.day, status: plan.tasks.length ? 'open' : 'empty', ids: plan.tasks.map(t => t.id), at: now })

/** Keep: timed picks via schedulePatch, all of them planned for today ({ today }) */
export const keepPatches = (tasks = [], picks = [], today) => picks.flatMap(p => {
  const t = tasks.find(x => x.id === p.id)
  return t ? [{ id: t.id, patch: p.time ? { ...schedulePatch(t, p.time, today), today } : { today } }] : []
})

/** Undo for Keep: the old value (or null) of every field Keep changed, from the tasks as they were */
export const undoPatches = (tasks = [], patches = []) => patches.flatMap(({ id, patch }) => {
  const t = tasks.find(x => x.id === id)
  return t ? [{ id, patch: Object.fromEntries(Object.keys(patch).map(k => [k, t[k] ?? null])) }] : []
})

/** has the user started working since `since` (a focus round on, or a check-off of, a planned task)? Then the plan is kept quietly */
export const startedSince = (data = {}, since = 0, ids = []) => {
  const mine = new Set(ids)
  return (data.focus || []).some(f => f?.ts >= since && mine.has(f.taskId)) ||
    (data.tasks || []).some(t => mine.has(t.id) && completionsOf(t).some(ts => ts >= since))
}

/** the short "Day planned · Undo" line: for 2 hours after a Keep the user tapped */
export const showKept = (state, now = Date.now()) =>
  state?.status === 'kept' && !state.auto && state.day === keyOf(new Date(now)) && now - (state.keptAt || 0) < KEPT_MS

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
/** '2 tasks placed, 1 for later today · 2 habits due · 1 goal to watch' */
export function summaryLine(plan) {
  const placed = plan.tasks.filter(t => t.time).length, later = plan.tasks.length - placed
  const first = placed && !later ? `${count(placed, 'task')} placed in your free time`
    : placed ? `${count(placed, 'task')} placed, ${later} for later today` : later ? `${count(later, 'task')} for later today` : ''
  return [first, plan.habits.length && `${count(plan.habits.length, 'habit')} due`, plan.goals.length && `${count(plan.goals.length, 'goal')} to watch`].filter(Boolean).join(' · ')
}

const WHY = { overdue: 'overdue', due: 'due today', important: 'important' }
/** the on-device model's prompt: one short sentence on why the day is arranged like this */
export const explainPrompt = plan => ({
  system: 'You explain a day plan in one short, warm sentence. Always write in clear, simple English. Plain text, no lists, no markdown.',
  prompt: `Today's plan:\n${plan.tasks.map(t => `- ${t.title}${t.time ? ` at ${t.time}` : ' (no time yet)'}${WHY[t.why] ? ` (${WHY[t.why]})` : ''}`).join('\n')}` +
    `${plan.habits.length ? `\nHabits due: ${plan.habits.map(h => h.name).join(', ')}` : ''}` +
    `${plan.goals.length ? `\nGoals to watch: ${plan.goals.map(g => g.title).join(', ')}` : ''}` +
    '\n\nIn one short sentence (under 25 words), tell the user why the day is arranged this way. No greeting.',
  temperature: 0.4,
})

/** the first sentence of a model answer, without quotes or markdown, at most ~140 characters ('' if unusable) */
export function cleanSentence(text) {
  const s = String(text || '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim().replace(/^["'“]+|["'”]+$/g, '').trim()
  if (!s || NON_LATIN.test(s)) return ''
  const one = (s.match(/^.*?[.!?](?=\s|$)/) || [s])[0]
  return one.length <= 140 ? one : one.slice(0, 140).replace(/\s+\S*$/, '') + '…'
}
