// Today: up to 3 goals with today's status; opens the Goals sheet. Nothing at all without goals.
import { useState } from 'react'
import { useData } from './data.jsx'
import Icon from './Icon.jsx'
import Goals, { useGoals, statusLine, goalTitle, Checkin } from './Goals.jsx'

const ORDER = { broken: 0, risk: 1, ok: 2, na: 3, off: 4 }
const SHOWN = 3

export default function GoalCard() {
  const { goals } = useData()
  const { read, today } = useGoals()
  const [open, setOpen] = useState(false)
  if (!goals.length) return null
  const active = goals.filter(g => !g.paused).map(g => ({ g, s: read(g).now }))
  // what needs attention first; rest days last
  const shown = active.sort((a, b) => ORDER[a.s.status] - ORDER[b.s.status]).slice(0, SHOWN)
  return (
    <>
      <div className="section-row">
        <h2 className="section">Goals</h2>
        <button className="link" onClick={() => setOpen(true)}>All goals</button>
      </div>
      <div className="card list-card goal-card">
        {!active.length && (
          <button className="row-item link-row" onClick={() => setOpen(true)}>
            <span className="row-icon"><Icon name="target" size={18} stroke={2.2} /></span>
            <span className="grow"><b>All goals are paused</b><span className="muted small block">Resume one, or add a new goal</span></span>
            <Icon name="chevron" />
          </button>
        )}
        {shown.map(({ g, s }) => (
          <div key={g.id} className="goal-entry">
            <button type="button" className="row-item goal-trk" onClick={() => setOpen(true)}>
              <span className={`goal-dot ${s.status}`} aria-hidden="true" />
              <span className="grow"><b className="goal-title">{goalTitle(g.rule)}</b><span className="muted small block">{statusLine(s)}</span></span>
            </button>
            <Checkin g={g} s={s} today={today} />
          </div>
        ))}
        {active.length > SHOWN && <button className="row-item link-row muted small" onClick={() => setOpen(true)}>+{active.length - SHOWN} more goals</button>}
      </div>
      {open && <Goals onClose={() => setOpen(false)} />}
    </>
  )
}
