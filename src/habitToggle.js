import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { haptic, useUX } from './ux.jsx'
import { allDueDone, weekStartOf } from './habitStats.js'
import { confetti } from './confetti.js'

/** toggle a habit day; celebrates when this tick completes every habit due today */
export function useHabitToggle() {
  const { habits, toggleHabit, updateHabit, habitDone, settings } = useData()
  const { toast } = useUX()
  return (h, k = dayKey()) => {
    const was = habitDone(h, k)
    if (was && h.auto && !h.done[k]) return // auto-tracked completion: nothing to untick
    toggleHabit(h.id, k)
    if (!was && h.skip?.[k]) { const { [k]: _, ...skip } = h.skip; updateHabit(h.id, { skip }) } // done wins over a rest day
    haptic(20)
    if (was || k !== dayKey()) return
    const opts = { weekStart: weekStartOf(settings) }
    const after = (x, d) => (x.id === h.id && d === k) || habitDone(x, d)
    if (!allDueDone(habits, habitDone, k, opts) && allDueDone(habits, after, k, opts)) {
      confetti()
      haptic([30, 60, 30])
      toast('All habits done today 🎉', { ms: 3500 })
    }
  }
}
