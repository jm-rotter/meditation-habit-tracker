import { useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { dayKey, lastDays } from './store.js'
import { inferSuggestions } from './habitInfer.js'
import { isNative, phone as nativePhone } from './native.js'

const FIELDS = ['auto', 'autoApp', 'autoMin', 'autoHours', 'autoTime']

/** one suggestion at a time: link a habit to what the phone already knows, or start tracking an app you already use */
export default function InferCard() {
  const { habits, phone, settings, suggest, habitDone, updateHabit, addHabit, removeHabit, updateSettings, suggestFeedback } = useData()
  const { toast } = useUX()
  const [access, setAccess] = useState(!isNative)
  useEffect(() => { if (isNative) nativePhone.hasAccess().then(setAccess, () => {}) }, [])
  const today = dayKey()
  const s = useMemo(() => (access ? inferSuggestions({ habits, phone, hidden: suggest?.hidden, today, settings })[0] : null), [access, habits, phone, suggest, today, settings])
  if (!s) return null

  const track = () => {
    const goal0 = settings.screenGoal
    if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
    if (s.add) {
      const h = addHabit(s.add)
      toast(`Tracking ${h.name} automatically`, { action: { label: 'Undo', onClick: () => { removeHabit(h.id); if (s.setGoal) updateSettings({ screenGoal: goal0 }) } } })
      return
    }
    const h = habits.find(x => x.id === s.habitId)
    const prev = Object.fromEntries(FIELDS.map(k => [k, h[k] ?? null]))
    const next = { ...Object.fromEntries(FIELDS.map(k => [k, null])), ...s.patch }
    const days = lastDays(30), filled = days.filter(k => !habitDone(h, k) && habitDone({ ...h, ...next }, k)).length
    updateHabit(h.id, next)
    toast(`${h.name} now ticks itself${filled ? `. ${filled} past day${filled > 1 ? 's' : ''} filled in` : ''}`, {
      action: { label: 'Undo', onClick: () => { updateHabit(h.id, prev); if (s.setGoal) updateSettings({ screenGoal: goal0 }) } },
    })
  }
  const hide = () => { suggestFeedback('dismiss', s.key); toast('Okay, not this one') }

  return (
    <section className="card infer-card" aria-label="Track automatically">
      <p className="infer-title">{s.title}</p>
      <p className="muted small">{s.text}</p>
      <div className="slip-actions">
        <button type="button" className="ghost" onClick={track}>Track automatically</button>
        <button type="button" className="link muted" onClick={hide}>Not this</button>
      </div>
    </section>
  )
}
