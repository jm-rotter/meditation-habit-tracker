// Evening shutdown planner (pure, no React): what each decision on a leftover task changes,
// and which tasks to offer as tomorrow's top 3. Used by Shutdown.jsx and tests/shutdown.test.mjs.
import { planSuggestions, plusDays, snoozePatch } from './taskDates.js'

export const KINDS = ['tomorrow', 'day', 'someday', 'done', 'delete']
/** decisions that keep the task but take it off today */
export const isMove = d => !!d && ['tomorrow', 'day', 'someday'].includes(d.kind)

/**
 * The change one decision makes: a task patch, 'done' / 'delete' (the caller completes or removes
 * the task), or null when the decision is not allowed (someday on a repeating task, a bad day).
 *  tomorrow: same as "move to tomorrow" (snoozePatch)
 *  day:      planned for that day; a due date that is today or overdue moves with it
 *  someday:  no plan, no due date, no time (never for repeating tasks: they need a due date)
 */
export function decisionPatch(task, decision, today) {
  if (!task || !decision) return null
  switch (decision.kind) {
    case 'tomorrow': return snoozePatch(task, today)
    case 'day': {
      const day = decision.day
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '') || day <= today) return null
      const p = { today: day }
      if (task.due && task.due <= today) p.due = day
      return p
    }
    case 'someday': return task.repeat ? null : { today: null, due: null, time: null }
    case 'done': return 'done'
    case 'delete': return 'delete'
    default: return null
  }
}

/** decisions that would actually do something, as [task, decision, patch] (skips undecided/refused) */
export function planShutdown(tasks, decisions, today) {
  const out = []
  for (const t of tasks) {
    const d = decisions[t.id], p = decisionPatch(t, d, today)
    if (p) out.push([t, d, p])
  }
  return out
}

/** counts for the toast and the "Day closed" summary */
export function shutdownCounts(plan) {
  const c = { moved: 0, done: 0, deleted: 0 }
  for (const [, d] of plan) c[d.kind === 'done' ? 'done' : d.kind === 'delete' ? 'deleted' : 'moved']++
  return c
}

/** adds (sign 1) or takes away (sign -1) one shutdown's counts from the day's running sum; never below 0 */
export function mergeCounts(prev, add, sign = 1) {
  const out = {}
  for (const k of ['moved', 'done', 'deleted', 'planned']) out[k] = Math.max(0, ((prev && prev[k]) || 0) + sign * ((add && add[k]) || 0))
  return out
}

/** '2 moved · 1 done' for the toast and the sheet */
export const countsText = ({ moved = 0, done = 0, deleted = 0 }) =>
  [moved && `${moved} moved`, done && `${done} done`, deleted && `${deleted} deleted`].filter(Boolean).join(' · ')
/** 'You finished 3, moved 2 and planned 3 for tomorrow.' (parts that are 0 are left out) */
export function closedLine(done, moved, planned) {
  const p = [done && `finished ${done}`, moved && `moved ${moved}`, planned && `planned ${planned} for tomorrow`].filter(Boolean)
  if (!p.length) return 'Rest well. Tomorrow is a fresh page.'
  return `You ${p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p.at(-1) : p[0]}. Rest well.`
}

/**
 * Candidates for tomorrow's top 3: tasks just moved to tomorrow first (in the order given), then
 * planSuggestions for tomorrow. Open tasks only, each once.
 */
export function tomorrowPicks(tasks = [], today, movedIds = []) {
  const by = new Map(tasks.map(t => [t.id, t])), seen = new Set(), out = []
  const add = t => { if (t && !t.done && !seen.has(t.id)) { seen.add(t.id); out.push(t) } }
  movedIds.forEach(id => add(by.get(id)))
  planSuggestions(tasks, plusDays(today, 1)).forEach(add)
  return out
}
