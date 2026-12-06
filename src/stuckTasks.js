// Pure logic for "stuck" tasks: ones that keep rolling forward. See StuckCard.jsx.
import { dateOf } from './taskDates.js'

const OVERDUE = 5, SLIPS = 3, MAX_STEP = 60
const gap = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5)

/** slips only count while the task is still on Today or overdue (Someday or a later day parks it) */
const slips = (t, today) => (t.today && t.today <= today) || (t.due && t.due <= today) ? t.slipDays || [] : []

/** open, non-repeating, and either overdue by 5+ days or planned-then-missed on 3+ separate days */
export const isStuck = (t, today) =>
  !t.done && !t.repeat && ((!!t.due && gap(t.due, today) >= OVERDUE) || slips(t, today).length >= SLIPS)

/** how many days it has been waiting (the longer of overdue days and days since the first slip) */
export const waitingDays = (t, today) =>
  Math.max(t.due && t.due < today ? gap(t.due, today) : 0, slips(t, today).length ? gap(slips(t, today)[0], today) : 0)

/** patches that note a missed plan: tasks planned for an earlier day and still open get that day appended */
export const recordSlips = (tasks, today) => tasks
  .filter(t => !t.done && !t.repeat && t.today && t.today < today && !t.slipDays?.includes(t.today))
  .map(t => ({ id: t.id, patch: { slipDays: [...(t.slipDays || []), t.today] } }))

/** the one stuck task to show: the longest waiting, skipping those hidden until a later day (hidden: { id: 'YYYY-MM-DD' }) */
export function pickStuck(tasks, today, hidden = {}) {
  let best = null, bw = -1
  for (const t of tasks) {
    if (!isStuck(t, today) || (hidden[t.id] && hidden[t.id] > today)) continue
    const w = waitingDays(t, today)
    if (w > bw) { best = t; bw = w }
  }
  return best
}

/** rule-based first steps, used when the on-device AI is not ready */
export const stepsFor = () => ['Open it and spend 10 minutes', 'Write the first rough part', 'Finish and check']

export const stepsPrompt = title => ({
  system: 'You break tasks into tiny first steps. Reply in English with exactly 3 lines, no other text.',
  prompt: `Task: "${title.slice(0, 120)}"\nWrite 3 very small, concrete steps (at most 8 words each) that get this started and finished. One step per line.`,
  temperature: 0.5,
})

/** 3 steps from a model answer (bullets and numbers stripped), or null when it did not give 3 */
export function parseSteps(text) {
  const out = String(text || '').split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).slice(0, 3)
  return out.length === 3 ? out.map(s => s.slice(0, MAX_STEP)) : null
}
