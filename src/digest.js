import { isDue, isPaused, weekStartOf } from './habitStats.js'
import { bucketOf, keyOf } from './taskDates.js'

// One calm morning notification instead of many. Pure: builds the text and the next days' schedule
// (digestNotify.js hands it to the OS). Also owns quiet hours, which per-item reminders respect.
// Ids: 4102–4104 (one per day ahead, short horizon so texts stay fresh), next to the daily reminder 4101.
export const DIGEST_ID = 4102, DAYS = 3
const HM = /^\d{2}:\d{2}$/
const pad = n => String(n).padStart(2, '0')
const mins = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

const CATEGORIES = new Set(['Social', 'Social media', 'Games', 'Video apps', 'Shopping apps', 'Messaging'])
const names = r => (r.apps || []).map(a => (CATEGORIES.has(a) ? a.toLowerCase() : a)).join(' and ') || 'phone'
const clock = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}${m ? `:${pad(m)}` : ''}${h >= 12 ? 'pm' : 'am'}` }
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

/** { title, body } for one day: '3 tasks · 2 habits · no Instagram until 11am' */
export function digestText({ tasks = 0, habits = 0, goals = [], checkin = false } = {}) {
  const parts = []
  if (tasks) parts.push(plural(tasks, 'task'))
  if (habits) parts.push(plural(habits, 'habit'))
  parts.push(...goals.map(goalPhrase).filter(Boolean).slice(0, 2))
  if (checkin) parts.push('log last night’s sleep')
  return { title: 'Your day', body: parts.join(' · ') || 'A clear day. A few quiet minutes are waiting.' }
}

/** the digest notifications to schedule: today's (if its time hasn't passed) and the following days */
export function digestPlan({ now = new Date(), settings = {}, tasks = [], habits = [], goals, sleep, habitDone = () => false } = {}) {
  if (!settings.digest) return []
  const time = HM.test(settings.digestTime || '') ? settings.digestTime : '08:00'
  const [hour, minute] = time.split(':').map(Number)
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute)
  const out = []
  for (let i = first <= now ? 1 : 0; out.length < DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, minute), k = keyOf(at), isToday = i === 0 || keyOf(now) === k
    const due = habits.filter(h => !isPaused(h, k) && isDue(h, k, d => habitDone(h, d), { weekStart: weekStartOf(settings) }) && !(isToday && habitDone(h, k)))
    const day = at.getDay()
    const gs = (Array.isArray(goals) ? goals : []).filter(g => g.rule && !g.paused && (!g.rule.days || g.rule.days.includes(day))).map(g => g.rule)
    const checkin = !!sleep && Object.keys(sleep).length > 0 && !sleep[k]
    out.push({ id: DIGEST_ID + out.length, at, ...digestText({ tasks: tasks.filter(t => !t.done && bucketOf(t, k) === 'today').length, habits: due.length, goals: gs, checkin }) })
  }
  return out
}

// ---- quiet hours ----
/** { from, to } when quiet hours are on, else null. Old backups have no fields: off, so nothing changes. */
export const quietOf = s => (s?.quiet ? { from: HM.test(s.quietFrom || '') ? s.quietFrom : '22:00', to: HM.test(s.quietTo || '') ? s.quietTo : '07:00' } : null)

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
