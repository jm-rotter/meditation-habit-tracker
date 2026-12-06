/**
 * Adaptive tuning: looks at how you've actually been doing and proposes small changes to your
 * goals, habit schedules, reminder times and focus length. Each proposal explains why and can be
 * applied with one tap (or automatically, with "Auto-tune" on); every applied change can be undone.
 * Runs on the device, using only data the app already has.
 */
import { addDays, dayKey, lastDays } from './store.js'
import { scheduleOf, weekStartOf } from './habitStats.js'
import { WEEKDAYS } from './habitStats.js'
import { isNative } from './native.js'

const DAY = 864e5
const SNOOZE = 21 * DAY
const hhmm = m => { m = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
const fmtTime = s => { const [h, m] = s.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null }
const fmtMins = m => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`)

/** due days in the last n days (excluding today) and how many were kept */
function recent(h, d, n) {
  const created = h.created || dayKey()
  const s = scheduleOf(h)
  const keys = []
  for (let i = 1; i <= n; i++) { const k = dayKey(addDays(new Date(), -i)); if (k >= created) keys.push(k) }
  if (s.type === 'weekly') {
    const kept = keys.filter(k => d.habitDone(h, k)).length
    return { due: Math.round((keys.length / 7) * s.count), kept, age: keys.length }
  }
  const due = keys.filter(k => s.type !== 'days' || s.days.includes(new Date(k + 'T12:00').getDay()))
  return { due: due.length, kept: due.filter(k => d.habitDone(h, k)).length, age: keys.length, keys }
}

/** all current proposals, most useful first */
export function proposals(d) {
  const out = []
  const adapt = d.adapt || {}
  const snoozed = id => adapt.dismissed?.[id] && Date.now() - adapt.dismissed[id] < SNOOZE
  const push = p => { if (!snoozed(p.id)) out.push(p) }
  const S = d.settings

  // ---- meditation goal ----
  const days7 = lastDays(8).slice(0, 7) // the 7 days before today
  const met = days7.filter(k => (d.minutesByDay[k] || 0) >= S.goal).length
  const active = days7.map(k => d.minutesByDay[k] || 0).filter(m => m > 0)
  const goalAge = Date.now() - (S.goalChangedAt || 0)
  if (goalAge > 7 * DAY) {
    if (met >= 6 && S.goal < 30) {
      const g = S.goal < 10 ? S.goal + 2 : S.goal + 5
      push({ id: 'goal-up', icon: '🧘', title: `Raise your daily goal to ${g} min`, why: `You hit your ${S.goal}-minute goal on ${met} of the last 7 days.`, apply: { settings: { goal: g, goalChangedAt: Date.now() } }, undo: { settings: { goal: S.goal } }, score: 3 })
    } else if (met <= 1 && active.length >= 2 && S.goal > 3) {
      const g = Math.max(3, Math.min(S.goal - 2, Math.round(median(active))))
      if (g < S.goal) push({ id: 'goal-down', icon: '🌱', title: `Make your daily goal ${g} min for now`, why: `You meditated on ${active.length} days but reached ${S.goal} min on ${met}. A goal you hit builds the habit faster.`, apply: { settings: { goal: g, goalChangedAt: Date.now() } }, undo: { settings: { goal: S.goal } }, score: 4 })
    }
  }

  // ---- habits ----
  const ws = weekStartOf(S)
  for (const h of d.habits) {
    const s = scheduleOf(h)
    const r = recent(h, d, 14)
    // too hard → make it smaller
    if (r.age >= 13 && r.due >= 4 && r.kept / r.due < 0.35) {
      let schedule = null, label = ''
      if (s.type === 'daily' || (s.type === 'days' && s.days.length > 3)) {
        // keep the three weekdays you actually manage most often
        const byDay = Array(7).fill(0)
        for (let i = 1; i <= 42; i++) { const k = dayKey(addDays(new Date(), -i)); if (d.habitDone(h, k)) byDay[new Date(k + 'T12:00').getDay()]++ }
        const pool = s.type === 'days' ? s.days : [0, 1, 2, 3, 4, 5, 6]
        const best = [...pool].sort((a, b) => byDay[b] - byDay[a] || ((a - ws + 7) % 7) - ((b - ws + 7) % 7)).slice(0, 3).sort((a, b) => ((a - ws + 7) % 7) - ((b - ws + 7) % 7))
        const any = best.some(x => byDay[x] > 0)
        schedule = any ? { type: 'days', days: best } : { type: 'weekly', count: 3 }
        label = any ? best.map(x => WEEKDAYS[x]).join(', ') : '3 times a week'
      } else if (s.type === 'weekly' && s.count > 1) { schedule = { type: 'weekly', count: s.count - 1 }; label = `${s.count - 1} times a week` }
      if (schedule) push({ id: `easier:${h.id}`, icon: h.icon, title: `Make “${h.name}” ${label}`, why: `You've kept it ${r.kept} of ${r.due} times in two weeks. A smaller target you hit beats a big one you miss.`, apply: { habit: h.id, patch: { schedule } }, undo: { habit: h.id, patch: { schedule: h.schedule || { type: 'daily' } } }, score: 5 })
    }
    // easy → stretch (weekly targets only; daily is already the max)
    if (s.type === 'weekly' && s.count < 6) {
      const r3 = recent(h, d, 21)
      if (r3.age >= 20 && r3.kept >= Math.round(3 * (s.count + 1))) push({ id: `harder:${h.id}`, icon: h.icon, title: `Go for ${s.count + 1}× a week on “${h.name}”`, why: `You've done it ${r3.kept} times in three weeks, more than your target of ${s.count} a week.`, apply: { habit: h.id, patch: { schedule: { type: 'weekly', count: s.count + 1 } } }, undo: { habit: h.id, patch: { schedule: h.schedule } }, score: 2 })
    }
    // reminder timing from when you actually tick it off
    const times = Object.entries(h.at || {}).filter(([k]) => Date.now() - new Date(k + 'T12:00') < 28 * DAY).map(([, m]) => m)
    if (times.length >= 5) {
      const m = median(times), target = hhmm(m - 15)
      if (h.remind && Math.abs(toMin(h.remind) - toMin(target)) >= 60) push({ id: `remind:${h.id}`, icon: '⏰', title: `Remind “${h.name}” at ${fmtTime(target)}`, why: `You usually tick it off around ${fmtTime(hhmm(m))}, not near your ${fmtTime(h.remind)} reminder.`, apply: { habit: h.id, patch: { remind: target } }, undo: { habit: h.id, patch: { remind: h.remind } }, score: 3 })
      else if (!h.remind && r.due >= 4 && r.kept / r.due < 0.6 && isNative) push({ id: `remind:${h.id}`, icon: '⏰', title: `Add a ${fmtTime(target)} reminder for “${h.name}”`, why: `You usually do it around ${fmtTime(hhmm(m))}. A nudge just before helps on the days you forget.`, apply: { habit: h.id, patch: { remind: target } }, undo: { habit: h.id, patch: { remind: null } }, score: 3 })
    }
  }

  // ---- focus length ----
  const fs = d.focus.filter(f => Date.now() - f.ts < 21 * DAY).slice(-10)
  const len = S.focusLen || 25
  if (fs.length >= 5) {
    const early = fs.filter(f => !f.completed && f.minutes < len * 0.8)
    if (early.length / fs.length > 0.5 && len > 15) {
      const n = Math.max(15, Math.round(median(early.map(f => f.minutes)) / 5) * 5)
      if (n < len) push({ id: 'focus-short', icon: '🎯', title: `Try ${n}-minute focus rounds`, why: `You ended ${early.length} of your last ${fs.length} rounds early, usually around ${Math.round(median(early.map(f => f.minutes)))} min.`, apply: { settings: { focusLen: n } }, undo: { settings: { focusLen: len } }, score: 3 })
    } else if (fs.every(f => f.completed) && len < 50) {
      const n = len < 25 ? 25 : 50
      push({ id: 'focus-long', icon: '🎯', title: `Try ${n}-minute focus rounds`, why: `You finished all of your last ${fs.length} rounds. Longer rounds mean deeper work.`, apply: { settings: { focusLen: n } }, undo: { settings: { focusLen: len } }, score: 1 })
    }
  }

  // ---- screen-time limit ----
  if (S.screenGoal > 0) {
    const pd = days7.map(k => d.phone.days[k]).filter(x => x?.available)
    if (pd.length >= 5) {
      const under = pd.filter(x => x.totalMs <= S.screenGoal * 60000).length
      const avg = pd.reduce((s, x) => s + x.totalMs, 0) / pd.length / 60000
      if (under === pd.length && S.screenGoal > 60) {
        const g = Math.max(60, S.screenGoal - 15)
        push({ id: 'screen-down', icon: '📵', title: `Lower your screen limit to ${fmtMins(g)}`, why: `You stayed under ${fmtMins(S.screenGoal)} every day this week.`, apply: { settings: { screenGoal: g } }, undo: { settings: { screenGoal: S.screenGoal } }, score: 2 })
      } else if (under <= 1) {
        const g = Math.ceil((avg * 0.9) / 15) * 15
        if (g > S.screenGoal) push({ id: 'screen-up', icon: '📱', title: `Set a reachable limit: ${fmtMins(g)}`, why: `You were over ${fmtMins(S.screenGoal)} on ${pd.length - under} of ${pd.length} days (average ${fmtMins(Math.round(avg))}). Start closer to where you are, then lower it.`, apply: { settings: { screenGoal: g } }, undo: { settings: { screenGoal: S.screenGoal } }, score: 3 })
      }
    }
  }

  return out.sort((a, b) => b.score - a.score)
}

/** apply a proposal's change (or its undo) through the data actions */
export function applyChange(d, change) {
  if (change.settings) d.updateSettings(change.settings)
  if (change.habit && d.habits.some(h => h.id === change.habit)) d.updateHabit(change.habit, change.patch)
}

/** short text for the coach: what was tuned recently and what's pending */
export function adaptSummary(d) {
  const log = (d.adapt?.log || []).filter(e => Date.now() - e.ts < 30 * DAY).slice(-5)
  const pend = proposals(d).slice(0, 3)
  const lines = []
  if (log.length) lines.push(`Recent automatic adjustments: ${log.map(e => e.title).join('; ')}.`)
  if (pend.length) lines.push(`Adjustments the app is suggesting: ${pend.map(p => `${p.title} (${p.why})`).join('; ')}.`)
  return lines.join('\n')
}
