import { isDue, isPaused, weekStartOf } from './habitStats.js'
import { bucketOf, keyOf } from './taskDates.js'
import { briefTime, quietWindow } from './notifyTimes.js'

// One calm morning notification instead of many. Pure: builds the text and the next days' schedule
// (digestNotify.js hands it to the OS). Also owns the quiet window, which per-item reminders respect.
// Ids: 4102–4104 (one per day ahead, short horizon so texts stay fresh). Times come from notifyTimes.js.
export const DIGEST_ID = 4102, DAYS = 3
const HM = /^\d{2}:\d{2}$/
const pad = n => String(n).padStart(2, '0')
const mins = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

const CATEGORIES = new Set(['Social', 'Social media', 'Games', 'Video apps', 'Shopping apps', 'Messaging'])
const names = r => (r.apps || []).map(a => (CATEGORIES.has(a) ? a.toLowerCase() : a)).join(' and ') || 'phone'
export const clock = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}${m ? `:${pad(m)}` : ''}${h >= 12 ? 'pm' : 'am'}` }
const fmtMin = m => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)}h${r % 60 ? ` ${pad(r % 60)}m` : ''}` : `${r}m` }

/** a goal rule in a few lowercase words ('' for goals the digest doesn't mention, like habit goals) */
export function goalPhrase(r) {
  if (!r) return ''
  switch (r.kind) {
    case 'appWindow': return `no ${names(r)} ${r.before ? `until ${clock(r.before)}` : `after ${clock(r.after)}`}`
    case 'appLimit': return r.minutes === 0 ? `no ${names(r)}` : `${names(r)} under ${fmtMin(r.minutes)}`
    case 'phoneDown': return `phone down by ${clock(r.before)}`
    case 'wake': return `up by ${clock(r.before)}`
    default: return ''
  }
}

/** { title, body } for one day, at most two lines: '3 tasks, first at 9:00 · 2 habits due' / 'Slept 7h 10m' */
export function digestText({ tasks = 0, firstAt = null, habits = 0, goals = [], sleptMs = 0 } = {}) {
  const l1 = []
  if (tasks) l1.push(plural(tasks, 'task') + (firstAt ? `, first at ${+firstAt.slice(0, 2)}:${firstAt.slice(3)}` : ''))
  if (habits) l1.push(`${plural(habits, 'habit')} due`)
  const l2 = sleptMs > 0 ? `Slept ${fmtMin(sleptMs / 60000)}` : goals.map(goalPhrase).filter(Boolean).slice(0, 2).join(' · ')
  return { title: 'Your day', body: [l1.join(' · '), l2].filter(Boolean).join('\n') || 'A clear day. Nothing planned yet.' }
}

/** the brief notifications to schedule: today's (if its time hasn't passed) and the following days */
export function digestPlan({ now = new Date(), settings = {}, tasks = [], habits = [], goals, sleep, phoneDays, habitDone = () => false } = {}) {
  if (!settings.digest) return []
  const [hour, minute] = briefTime({ sleep, phoneDays, now }).split(':').map(Number)
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
  const out = []
  for (let i = first <= now ? 1 : 0; out.length < DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute), k = keyOf(at), isToday = keyOf(now) === k
    const due = habits.filter(h => !isPaused(h, k) && isDue(h, k, d => habitDone(h, d), { weekStart: weekStartOf(settings) }) && !(isToday && habitDone(h, k)))
    const day = at.getDay()
    const gs = (Array.isArray(goals) ? goals : []).filter(g => g.rule && !g.paused && (!g.rule.days || g.rule.days.includes(day))).map(g => g.rule)
    const todays = tasks.filter(t => !t.done && bucketOf(t, k) === 'today')
    const firstAt = todays.filter(t => t.due === k && HM.test(t.time || '')).map(t => t.time).sort()[0] || null
    out.push({ id: DIGEST_ID + out.length, at, ...digestText({ tasks: todays.length, firstAt, habits: due.length, goals: gs, sleptMs: isToday ? sleep?.[k]?.ms : 0 }) })
  }
  return out
}

// ---- quiet hours ----
/** { from, to } (inferred from sleep and phone use) when 'Quiet at night' is on, else null */
export const quietOf = (s, ctx) => (s?.quiet ? quietWindow(ctx) : null)

/** is clock time hm ('HH:MM') inside the quiet window? (the window may cross midnight) */
export function inQuiet(hm, q) {
  if (!q) return false
  const t = mins(hm), a = mins(q.from), b = mins(q.to)
  if (a === b) return false
  return a < b ? t >= a && t < b : t >= a || t < b
}

/** where a reminder at hm lands: unchanged, or held until quiet hours end (dayShift 1 = the next day) */
export function holdTime(hm, q) {
  if (!inQuiet(hm, q)) return { hm, dayShift: 0 }
  return { hm: q.to, dayShift: mins(q.from) > mins(q.to) && mins(hm) >= mins(q.from) ? 1 : 0 }
}

/** the same for a Date */
export function holdAt(date, q) {
  const { hm, dayShift } = holdTime(`${pad(date.getHours())}:${pad(date.getMinutes())}`, q)
  if (hm === `${pad(date.getHours())}:${pad(date.getMinutes())}`) return date
  const [h, m] = hm.split(':').map(Number)
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + dayShift, h, m)
}
