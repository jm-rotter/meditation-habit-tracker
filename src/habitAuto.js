import { fmtDur } from './phone.js'
import { HABIT_COLORS } from './content.js'
import { dayKey } from './store.js'

// How a habit can complete itself from data the app already has
export const AUTO_TYPES = {
  meditate: { label: 'Meditation', hint: 'Done when you meditate (any length)' },
  screen: { label: 'Screen limit', hint: 'Done on days you stay under your daily phone limit' },
  night: { label: 'Phone-free night', hint: 'Done when you don’t use your phone 12–5 am' },
  task: { label: 'Do-first task', hint: 'Done when you complete any task' },
  mood: { label: 'Mood check-in', hint: 'Done when you log your mood' },
  focus: { label: 'Focus 25 min', hint: 'Done after 25+ minutes of focus sessions' },
  journal: { label: 'Journal', hint: 'Done when you write a journal entry' },
}

const C = HABIT_COLORS
const STARTERS = [
  { icon: '🧘', name: 'Meditate', auto: 'meditate', color: C[0], why: 'Tracks itself every time you finish a session.' },
  { icon: '💧', name: 'Drink water', color: C[1], why: 'A tiny anchor habit most people can keep.' },
  { icon: '🏃', name: 'Move for 20 minutes', color: C[5], why: 'Daily movement lifts mood and sleep.' },
  { icon: '📖', name: 'Read 10 pages', color: C[3], why: 'A screen-free way to wind down.' },
  { icon: '✍️', name: 'Journal for 3 minutes', color: C[2], why: 'Clears your head and builds self-awareness.' },
]

/**
 * Turn what we know about the user into habit ideas.
 * ctx: { habits, A (phone analysis), sessions, moods, tasks, timeWeek [{key,totals}], settings }
 */
export function suggestHabits({ habits, A, sessions, moods, tasks, timeWeek, settings }) {
  const out = []
  const push = s => out.push({ key: s.auto || s.name, color: C[out.length % C.length], ...s })

  // meditation
  const last14 = sessions.filter(s => Date.now() - s.ts < 14 * 864e5)
  if (last14.length < 4) push({ icon: '🧘', name: 'Meditate for 5 minutes', auto: 'meditate', why: last14.length ? `You meditated ${last14.length} time${last14.length > 1 ? 's' : ''} in two weeks. A small daily slot builds the routine.` : 'Start small: five minutes, every day. It checks itself off automatically.' })
  const evening = last14.filter(s => new Date(s.ts).getHours() >= 19).length
  if (last14.length >= 4 && evening / last14.length > 0.6) push({ icon: '🌙', name: 'Evening wind-down', why: 'Most of your sessions are in the evening. Make it a fixed cue right before bed.' })

  // phone
  if (A?.haveData) {
    if (A.nightAvgMs > 10 * 60000) push({ icon: '📵', name: 'Phone-free after midnight', auto: 'night', why: `You average ${fmtDur(A.nightAvgMs)} of phone use between midnight and 5 am.` })
    if (!settings.screenGoal && A.avgDaily > 2 * 3600000) {
      const goal = Math.max(60, Math.floor((A.avgDaily * 0.8) / 3600000 * 2) / 2 * 60)
      push({ icon: '⏱️', name: `Stay under ${fmtDur(goal * 60000)} of screen time`, auto: 'screen', setGoal: goal, why: `You average ${fmtDur(A.avgDaily)} a day. This sets a limit about 20% lower and tracks it for you.` })
    }
    const social = A.categories?.find(c => c.cat === 'Social')
    if (social && social.share > 0.25) push({ icon: '🌅', name: 'No social media before 10 am', why: `Social apps are ${Math.round(social.share * 100)}% of your phone time. A calm morning protects your focus.` })
    if (A.microShare > 0.3) push({ icon: '📴', name: 'Phone-free first 30 minutes', why: `${Math.round(A.microShare * 100)}% of your screen-ons are quick checks under 30 seconds.` })
    const top = A.apps?.[0]
    if (top && top.msPerDay > 75 * 60000 && !['Productivity', 'Wellbeing', 'Utilities'].includes(top.cat)) push({ icon: '🎯', name: `Cap ${top.label} at 45 minutes`, why: `${top.label} takes ${fmtDur(top.msPerDay)} a day, your biggest single use of time.` })
  }

  // mood
  const recentMoods = Object.entries(moods).sort().slice(-10).map(([, v]) => v)
  if (recentMoods.length >= 4 && recentMoods.reduce((a, b) => a + b, 0) / recentMoods.length < 3) push({ icon: '🙏', name: 'Name three good things', why: 'Your recent mood check-ins trend low. A short gratitude note is a gentle, proven lift.' })
  if (recentMoods.length < 3) push({ icon: '🙂', name: 'Daily mood check-in', auto: 'mood', why: 'Logging how you feel reveals what actually helps. It tracks itself.' })

  // tasks
  const overdue = tasks.filter(t => !t.done && t.due && t.due < dayKey()).length
  const doFirst = tasks.filter(t => !t.done && t.urgent && t.important).length
  if (overdue >= 2 || doFirst >= 3) push({ icon: '✅', name: 'Finish one Do-first task', auto: 'task', why: `${overdue ? `${overdue} overdue` : `${doFirst} urgent & important`} tasks are waiting. Doing one daily keeps the matrix clear.` })
  if (tasks.length >= 3) push({ icon: '🗓️', name: 'Plan tomorrow in 5 minutes', why: 'You use the priority matrix. A nightly look keeps “important” from becoming “urgent”.' })

  // day log
  const logged = timeWeek.filter(d => Object.keys(d.totals).length)
  if (logged.length >= 3) {
    const avg = cat => logged.reduce((s, d) => s + (d.totals[cat] || 0), 0) / logged.length
    if (avg('Exercise') < 20 * 60000) push({ icon: '🏃', name: 'Move for 20 minutes', why: `Your day log shows only ${fmtDur(avg('Exercise'))} of exercise a day.` })
    const sleep = avg('Sleep'); if (sleep > 0 && sleep < 7 * 3600000) push({ icon: '😴', name: 'Aim for 7+ hours of sleep', why: `You’ve logged about ${fmtDur(sleep)} of sleep a night.` })
  }

  // starters when there's little data
  for (const s of STARTERS) push(s)

  const have = h => habits.some(x => (s => (s.auto && x.auto === s.auto) || x.name.toLowerCase() === s.name.toLowerCase())(h))
  const seen = new Set()
  return out.filter(s => !have(s) && !seen.has(s.key) && seen.add(s.key)).slice(0, 5)
}
