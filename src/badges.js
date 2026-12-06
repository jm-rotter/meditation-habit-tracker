import { bestStreak } from './store.js'
import { PROGRAMS } from './content.js'

/** Achievement definitions. check(ctx) -> [current, target] */
export const BADGES = [
  { id: 'first', icon: '🌱', title: 'First Breath', desc: 'Complete your first session', check: c => [c.sessions.length, 1] },
  { id: 'streak3', icon: '🔥', title: 'Warming Up', desc: 'Meditate 3 days in a row', check: c => [c.bestMed, 3] },
  { id: 'streak7', icon: '🔥', title: 'One Week Strong', desc: 'Meditate 7 days in a row', check: c => [c.bestMed, 7] },
  { id: 'streak30', icon: '🏆', title: 'Unshakeable', desc: 'Meditate 30 days in a row', check: c => [c.bestMed, 30] },
  { id: 'hour1', icon: '⏳', title: 'First Hour', desc: '60 minutes of meditation in total', check: c => [c.medMin, 60] },
  { id: 'hour10', icon: '🧘', title: 'Ten Hours Within', desc: '600 minutes of meditation in total', check: c => [c.medMin, 600] },
  { id: 'explorer', icon: '🧭', title: 'Explorer', desc: 'Try 6 different sessions', check: c => [c.distinct, 6] },
  { id: 'breather', icon: '🌬️', title: 'Breath Master', desc: 'Complete 10 breathing exercises', check: c => [c.breaths, 10] },
  { id: 'sleeper', icon: '🌙', title: 'Sweet Dreams', desc: 'Use 5 sleep sessions or stories', check: c => [c.sleeps, 5] },
  { id: 'early', icon: '🌅', title: 'Early Riser', desc: 'Meditate before 7 am', check: c => [c.early, 1] },
  { id: 'program1', icon: '🎓', title: 'Graduate', desc: 'Finish a program', check: c => [c.programsDone, 1] },
  { id: 'programAll', icon: '🌟', title: 'Lifelong Learner', desc: `Finish all ${PROGRAMS.length} programs`, check: c => [c.programsDone, PROGRAMS.length] },
  { id: 'focus1', icon: '🎯', title: 'In the Zone', desc: 'Complete a focus round', check: c => [c.focusRounds, 1] },
  { id: 'focus10h', icon: '🚀', title: 'Deep Worker', desc: '10 hours of focus in total', check: c => [c.focusMin, 600] },
  { id: 'focus90', icon: '🤿', title: 'Deep Diver', desc: 'Finish a 90-minute focus round', check: c => [c.longFocus, 1] },
  { id: 'tasks10', icon: '✅', title: 'Getting Things Done', desc: 'Complete 10 tasks', check: c => [c.tasksDone, 10] },
  { id: 'tasks50', icon: '🗂️', title: 'Priority Pro', desc: 'Complete 50 tasks', check: c => [c.tasksDone, 50] },
  { id: 'planner', icon: '🗓️', title: 'Architect', desc: 'Plan 10 blocks in your day planner', check: c => [c.plans, 10], legacy: true }, // planner removed: only shown once earned
  { id: 'habit7', icon: '📈', title: 'Habit Formed', desc: 'Keep any habit for 7 days straight', check: c => [c.bestHabit, 7] },
  { id: 'habit30', icon: '💎', title: 'Second Nature', desc: 'Keep any habit for 30 days straight', check: c => [c.bestHabit, 30] },
  { id: 'journal7', icon: '📓', title: 'Reflective', desc: 'Write 7 journal entries', check: c => [c.journal, 7] },
  { id: 'mood14', icon: '🙂', title: 'Self-Aware', desc: 'Check in your mood 14 times', check: c => [c.moods, 14] },
  { id: 'daylog', icon: '🕰️', title: 'Time Keeper', desc: 'Focus on 5 different days', check: c => [c.loggedDays, 5] },
  { id: 'phone7', icon: '📵', title: 'Digital Balance', desc: 'Stay under your screen-time limit 7 days', check: c => [c.underGoal, 7] },
]

export function badgeContext(d) {
  const medDays = Object.keys(d.minutesByDay).filter(k => d.minutesByDay[k] > 0)
  const habitBest = Math.max(0, ...d.habits.map(h => bestStreak(Object.keys(h.done).concat(Object.keys(d.minutesByDay).filter(k => h.auto === 'meditate' && d.minutesByDay[k] > 0)))))
  const goal = d.settings.screenGoal
  return {
    sessions: d.sessions,
    bestMed: bestStreak(medDays),
    medMin: d.sessions.reduce((s, x) => s + x.minutes, 0),
    distinct: new Set(d.sessions.map(s => s.title)).size,
    breaths: d.sessions.filter(s => s.kind === 'breath').length,
    sleeps: d.sessions.filter(s => /sleep|story|night|lake|train|letting go/i.test(s.title)).length,
    early: d.sessions.some(s => new Date(s.ts).getHours() < 7) ? 1 : 0,
    programsDone: PROGRAMS.filter(p => Object.keys(d.programs[p.id]?.done || {}).length >= p.days.length).length,
    focusRounds: d.focus.filter(f => f.completed).length,
    focusMin: d.focus.reduce((s, f) => s + f.minutes, 0),
    longFocus: d.focus.some(f => f.completed && f.minutes >= 90) ? 1 : 0,
    tasksDone: d.tasks.reduce((n, t) => n + (t.done ? 1 : 0) + (t.completions?.length || 0), 0), // repeating tasks count each completion
    plans: d.plans.length,
    bestHabit: habitBest,
    journal: d.journal.length,
    moods: Object.keys(d.moods).length,
    loggedDays: new Set(d.time.map(b => new Date(b.start).toDateString())).size,
    underGoal: goal ? Object.values(d.phone.days).filter(x => x.available && !x.partial && x.totalMs <= goal * 60000).length : 0,
  }
}

export function evaluateBadges(d) {
  const c = badgeContext(d)
  return BADGES.filter(b => !b.legacy || d.badges[b.id] || b.check(c)[0] >= b.check(c)[1])
    .map(b => { const [cur, target] = b.check(c); return { ...b, cur: Math.min(cur, target), target, done: cur >= target, at: d.badges[b.id] } })
}
