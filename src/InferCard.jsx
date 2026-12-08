import { useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { dayKey, lastDays } from './store.js'
import { analyze } from './phone.js'
import { inferSuggestions } from './habitInfer.js'
import { suggestHabits } from './suggest.js'
import { ideaQueue, liveHidden } from './habitIdea.js'
import { isNative, phone as nativePhone } from './native.js'
import { useSlipIdea } from './HabitSlipCard.jsx'
import { useAIIdeas } from './AIIdeas.jsx'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const FIELDS = ['auto', 'autoApp', 'autoMin', 'autoHours', 'autoTime', 'autoSteps']
const PICKS = 3

/** Link a habit to what the phone already knows, or start tracking an app you already use: the Idea card view. */
function useInferView() {
  const { habits, settings, habitDone, updateHabit, addHabit, removeHabit, updateSettings } = useData()
  const { toast } = useUX()
  return s => {
    const goal0 = settings.screenGoal
    const track = () => {
      if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
      if (s.add) {
        const h = addHabit(s.add)
        return toast(tr("Tracking {h_name} automatically", { h_name: h.name }), { action: { label: 'Undo', onClick: () => { removeHabit(h.id); if (s.setGoal) updateSettings({ screenGoal: goal0 }) } } })
      }
      const h = habits.find(x => x.id === s.habitId)
      const prev = Object.fromEntries(FIELDS.map(k => [k, h[k] ?? null]))
      const next = { ...Object.fromEntries(FIELDS.map(k => [k, null])), ...s.patch }
      const filled = lastDays(30).filter(k => !habitDone(h, k) && habitDone({ ...h, ...next }, k)).length
      updateHabit(h.id, next)
      toast(`${h.name} now ticks itself${filled ? `. ${filled} past day${filled > 1 ? 's' : ''} filled in` : ''}`, {
        action: { label: 'Undo', onClick: () => { updateHabit(h.id, prev); if (s.setGoal) updateSettings({ screenGoal: goal0 }) } },
      })
    }
    return { kicker: 'Track automatically', icon: s.add?.icon || '📲', title: s.title, text: s.text, actions: [{ label: s.add ? 'Add' : 'Track automatically', run: track }] }
  }
}

/** One idea under the board: inference, then the slip check-in, the top suggestions, then the coach's ideas. Nothing qualifies, nothing shows. */
export default function IdeaCard({ onEdit }) {
  const d = useData()
  const { habits, habitDone, addHabit, removeHabit, updateSettings, suggestFeedback, suggestUnhide } = d
  const { toast } = useUX()
  const [access, setAccess] = useState(!isNative)
  const [at, setAt] = useState(0)
  useEffect(() => { if (isNative) nativePhone.hasAccess().then(setAccess, () => {}) }, [])
  const today = dayKey()
  const hidden = useMemo(() => liveHidden(d.suggest?.hidden), [d.suggest])
  const infer = useMemo(() => inferSuggestions({ habits, phone: d.phone, hidden, today, settings: d.settings, access }), [access, habits, d.phone, hidden, today, d.settings])
  const A = useMemo(() => analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: d.settings.screenGoal }), [d.phone, d.minutesByDay, d.moods, d.settings.screenGoal])
  const picks = useMemo(() => suggestHabits({ habits, habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal,
    settings: d.settings, learn: { ...d.suggest, hidden }, seed: today }).slice(0, PICKS),
  [habits, A, d.sessions, d.moods, d.moodTags, d.tasks, d.focus, d.journal, d.settings, d.suggest, hidden, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const slip = useSlipIdea(onEdit)
  const ai = useAIIdeas()
  const inferView = useInferView()
  const queue = ideaQueue({ infer, slip, picks, ai: ai.list, coach: ai.coach })
  const idea = queue.length ? queue[at % queue.length] : null
  const writing = idea?.src === 'coach'
  useEffect(() => { if (writing && !ai.busy) ai.write() }, [writing]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!idea) return null

  const hideKey = () => { const k = idea.key; suggestFeedback('dismiss', k); return () => suggestUnhide(k) }
  const v = idea.src === 'infer' ? { ...inferView(idea.data), notNow: hideKey }
    : idea.src === 'slip' ? idea.data
    : idea.src === 'pick' ? (s => ({
      kicker: 'Idea', icon: s.icon, title: s.name, text: s.why, notNow: hideKey,
      actions: [{ label: 'Add', run: () => {
        const goal0 = d.settings.screenGoal
        const h = addHabit({ name: s.name, icon: s.icon, color: s.color, auto: s.auto || null, suggestKey: s.key })
        suggestFeedback('add', s.key, h.id)
        if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
        toast(tr("Added {s_name}", { s_name: s.name }), { icon: s.icon, action: { label: 'Undo', onClick: () => { removeHabit(h.id); if (s.setGoal) updateSettings({ screenGoal: goal0 }) } } })
      } }],
    }))(idea.data)
    : idea.src === 'ai' ? (x => ({ kicker: 'From your coach', icon: x.icon, title: x.name, text: x.why, notNow: () => ai.drop(x), gone: true, actions: [{ label: 'Add', run: () => ai.add(x) }] }))(idea.data)
    : { kicker: 'From your coach', icon: <Icon name="sparkle" size={20} />, title: 'Writing ideas for you…', text: 'Your on-device coach is looking at your week.', notNow: ai.skip, gone: true, actions: [] }
  const notNow = () => { const undo = v.notNow(); toast(v.gone ? tr("Okay, not this one") : tr("Hidden for a week"), { action: { label: 'Undo', onClick: undo } }) }

  return (
    <section className="card idea-card" aria-label={tr("Habit idea")} aria-live="polite">
      <div className="idea-main">
        <span className="idea-icon" aria-hidden="true">{v.icon}</span>
        <div className="grow">
          <p className="idea-kicker muted small">{v.kicker}</p>
          <p className="idea-title">{v.title}</p>
          {v.text && <p className="muted small">{v.text}</p>}
        </div>
      </div>
      <div className={`slip-actions ${v.actions.length > 1 ? 'multi' : ''}`}>
        {v.actions.map(a => <button key={a.label} type="button" className="ghost" onClick={a.run}>{a.label === 'Add' && <Icon name="plus" size={16} stroke={2.4} />}{a.label}</button>)}
        <span className="idea-links">
          {queue.length > 1 && <button type="button" className="link" onClick={() => setAt(i => (i % queue.length) + 1)}>{tr("Another")}</button>}
          <button type="button" className="link muted" onClick={notNow}>{tr("Not now")}</button>
        </span>
      </div>
    </section>
  )
}
