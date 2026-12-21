import { useData } from './data.jsx'
import { blocker as nb } from './native.js'
import { openQuestions, questionStats, reviewDue } from './questions.js'
import { useUX } from './ux.jsx'
import { tr } from './i18n.js'

const when = (at, now) => {
  const t = new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)
  return days === 0 ? t : days === 1 ? tr("Yesterday, {v1}", { v1: t }) : new Date(at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
}

/** feature: q-friction. Evening review of the questions saved instead of asking Gemini: ask it now, or let it go */
export default function QuestionsCard({ now }) {
  const { questions, decideQuestion, blocker } = useData()
  const { toast } = useUX()
  if (!blocker.notebook || !reviewDue(questions, new Date(now), blocker.reviewHour)) return null
  const open = openQuestions(questions), st = questionStats(questions, now)
  const choose = (q, status) => {
    decideQuestion(q.id, status)
    if (status === 'asked') nb.askGemini(q.text)
    toast(status === 'asked' ? tr("Copied. Paste it into Gemini") : tr("Let go"), { icon: status === 'asked' ? '📋' : '🍃', action: { label: 'Undo', onClick: () => decideQuestion(q.id, 'open') } })
  }
  return (
    <>
      <div className="section-row">
        <h2 className="section">{tr("Still want to know?")}</h2>
        {st.dropped > 0 && <span className="muted small">{tr("{v1} of {v2} let go this week", { v1: st.dropped, v2: st.saved })}</span>}
      </div>
      <div className="card q-list">
        {open.map(q => (
          <div key={q.id} className="q-row">
            <div className="grow"><b>{q.text}</b><div className="muted small">{when(q.at, now)}</div></div>
            <div className="q-actions">
              <button type="button" className="ghost small-btn" onClick={() => choose(q, 'dropped')}>{tr("Let go")}</button>
              <button type="button" className="primary small-btn" onClick={() => choose(q, 'asked')}>{tr("Ask")}</button>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
