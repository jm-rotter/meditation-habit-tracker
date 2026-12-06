import { useMemo } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { GOAL_MIN, goalOf } from './habitAmount.js'
import { habitSlip } from './habitSlip.js'

/** A kind check-in for the habit that has slipped the most, as an Idea card view. Not now snoozes it for a week. */
export function useSlipIdea(onEdit) {
  const { habits, habitDone, updateHabit } = useData()
  const { toast } = useUX()
  const today = dayKey()
  const slip = useMemo(() => habitSlip(habits, habitDone, today)[0], [habits, habitDone, today])
  const h = slip && habits.find(x => x.id === slip.id)
  if (!h) return null
  const g = goalOf(h)
  const undo = (patch, text) => {
    const prev = Object.fromEntries(Object.keys(patch).map(k => [k, h[k] ?? null]))
    updateHabit(h.id, patch)
    toast(text, { action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
  }
  const smaller = () => {
    if (!g || g.n <= GOAL_MIN) return onEdit(h)
    const n = Math.max(GOAL_MIN, Math.ceil(g.n / 2))
    undo({ goal: { ...h.goal, n }, slipDismissed: today }, `${h.name} goal is now ${n} ${g.unit}`)
  }
  const pause = () => undo({ pausedFrom: today, pausedUntil: dayKey(addDays(parseKey(today), 6)) }, `${h.name} paused for a week`)
  return {
    id: h.id, kicker: 'Check-in', icon: h.icon, title: `Rough week with ${h.name}?`, text: 'Keeping going is fine too.',
    actions: [{ label: 'Make it smaller', run: smaller }, { label: 'Pause a week', run: pause }],
    notNow: () => { const prev = h.slipDismissed ?? null; updateHabit(h.id, { slipDismissed: today }); return () => updateHabit(h.id, { slipDismissed: prev }) },
  }
}
