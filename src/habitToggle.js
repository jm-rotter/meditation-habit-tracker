import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { haptic, useUX } from './ux.jsx'
import { allDueDone, weekStartOf } from './habitStats.js'
import { confetti } from './confetti.js'
import { fullPatch, goalOf, stepPatch } from './habitAmount.js'

/** celebrate when habit h newly becoming done on day k completes every habit due today */
function useCelebrate() {
  const { habits, habitDone, settings } = useData()
  const { toast } = useUX()
  return (h, k) => {
    if (k !== dayKey()) return
    const opts = { weekStart: weekStartOf(settings) }
    const after = (x, d) => (x.id === h.id && d === k) || habitDone(x, d)
    if (!allDueDone(habits, habitDone, k, opts) && allDueDone(habits, after, k, opts)) {
      confetti()
      haptic([30, 60, 30])
      toast('All habits done today 🎉', { ms: 3500 })
    }
  }
}

/** done wins over a rest day: { skip } without k, or null when there is nothing to clear */
const clearSkip = (h, k) => { if (!h.skip?.[k]) return null; const { [k]: _, ...skip } = h.skip; return { skip } }

/** toggle a habit day; celebrates when this tick completes every habit due today. Amount habits go fully done / cleared. */
export function useHabitToggle() {
  const { toggleHabit, updateHabit, habitDone } = useData()
  const celebrate = useCelebrate()
  return (h, k = dayKey()) => {
    const was = habitDone(h, k)
    if (was && h.auto && !h.done[k]) return // auto-tracked completion: nothing to untick
    const sk = !was && clearSkip(h, k)
    if (goalOf(h)) updateHabit(h.id, { ...fullPatch(h, k, !was), ...sk })
    else {
      toggleHabit(h.id, k)
      if (sk) updateHabit(h.id, sk)
    }
    haptic(20)
    if (!was) celebrate(h, k)
  }
}

/** amount habits: add `delta` steps on day k; celebrates like the toggle when the step completes today's last due habit */
export function useHabitStep() {
  const { updateHabit, habitDone } = useData()
  const celebrate = useCelebrate()
  return (h, delta = 1, k = dayKey()) => {
    if (!goalOf(h)) return
    const was = habitDone(h, k), patch = stepPatch(h, k, delta)
    const now = !!patch.done[k]
    updateHabit(h.id, { ...patch, ...(now && clearSkip(h, k)) })
    haptic(15)
    if (!was && now) celebrate(h, k)
  }
}
