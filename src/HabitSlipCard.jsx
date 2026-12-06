import { useMemo } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { GOAL_MIN, goalOf } from './habitAmount.js'
import { habitSlip, pausedHabit } from './habitSlip.js'

/** a kind check-in for the habit that has slipped the most: make it smaller, pause a week, or keep going */
export default function HabitSlipCard({ onEdit }) {
  const { habits, habitDone, updateHabit } = useData()
  const { toast } = useUX()
  const today = dayKey()
  const slip = useMemo(() => habitSlip(habits, habitDone, today)[0], [habits, habitDone, today])
  const paused = !slip && pausedHabit(habits, today)
  const h = slip ? habits.find(x => x.id === slip.id) : paused
  if (!h) return null
  const g = goalOf(h)
  const undo = (patch, text) => {
    const prev = Object.fromEntries(Object.keys(patch).map(k => [k, h[k] ?? null]))
    updateHabit(h.id, patch)
    toast(text, { action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
  }
  if (paused) return (
    <section className="card slip-card" aria-label="Paused habit">
      <p className="slip-text"><b>{h.name}</b> is paused until {parseKey(h.pausedUntil).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}.</p>
      <div className="slip-actions">
        <button type="button" className="ghost" onClick={() => undo({ pausedFrom: null, pausedUntil: null }, `${h.name} resumed`)}>Resume</button>
      </div>
    </section>
  )
  const smaller = () => {
    if (!g || g.n <= GOAL_MIN) return onEdit(h)
    const n = Math.max(GOAL_MIN, Math.ceil(g.n / 2))
    undo({ goal: { ...h.goal, n }, slipDismissed: today }, `${h.name} goal is now ${n} ${g.unit}`)
  }
  const pause = () => undo({ pausedFrom: today, pausedUntil: dayKey(addDays(parseKey(today), 6)) }, `${h.name} paused for a week`)
  return (
    <section className="card slip-card" aria-label="Habit check-in">
      <p className="slip-text">Rough week with <b>{h.name}</b>? Make it smaller, pause it, or keep going.</p>
      <div className="slip-actions">
        <button type="button" className="ghost" onClick={smaller}>Make it smaller</button>
        <button type="button" className="ghost" onClick={pause}>Pause a week</button>
        <button type="button" className="link muted" onClick={() => undo({ slipDismissed: today }, 'Okay, keep going')}>Keep going</button>
      </div>
    </section>
  )
}
