import { useState } from 'react'
import { useData } from './data.jsx'
import { evaluateBadges } from './badges.js'
import { parseKey } from './store.js'

/** Achievements: a compact strip (recent unlocks + closest next ones) that expands to the full grid */
export default function Awards() {
  const d = useData()
  const [all, setAll] = useState(false)
  const list = evaluateBadges(d).sort((a, b) => (b.done - a.done) || (b.done ? (b.at || '').localeCompare(a.at || '') : b.cur / b.target - a.cur / a.target))
  const got = list.filter(b => b.done).length
  const done = list.filter(b => b.done), todo = list.filter(b => !b.done)
  // collapsed: up to two most recent unlocks, then the closest next ones (always four tiles)
  const shown = all ? list : [...done.slice(0, Math.max(2, 4 - todo.length)), ...todo].slice(0, 4)
  return (
    <div className="awards">
      <div className="section-row"><h2 className="section">Achievements <small className="muted">{got}/{list.length}</small></h2>
        <button className="link" onClick={() => setAll(a => !a)}>{all ? 'Show less' : 'See all'}</button></div>
      <div className="share awards-bar"><i style={{ width: `${(got / list.length) * 100}%`, background: 'linear-gradient(90deg,var(--accent),var(--accent2))' }} /></div>
      <div className="badge-grid">
        {shown.map(b => (
          <div key={b.id} className={`card badge ${b.done ? 'got' : ''}`}>
            <div className="badge-icon">{b.icon}</div>
            <b>{b.title}</b>
            <span className="muted small">{b.desc}</span>
            {b.done ? <span className="badge-date">{b.at ? parseKey(b.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Unlocked'}</span>
              : <div className="badge-prog"><div className="share"><i style={{ width: `${(b.cur / b.target) * 100}%`, background: 'var(--accent)' }} /></div><small className="muted">{b.cur}/{b.target}</small></div>}
          </div>
        ))}
      </div>
    </div>
  )
}
