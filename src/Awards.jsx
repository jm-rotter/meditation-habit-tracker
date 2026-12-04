import { useData } from './data.jsx'
import { evaluateBadges } from './badges.js'
import { parseKey } from './store.js'

export default function Awards() {
  const d = useData()
  const list = evaluateBadges(d)
  const got = list.filter(b => b.done).length
  return (
    <div>
      <div className="card awards-head"><b className="big-num">{got}</b><span className="muted"> of {list.length} achievements unlocked</span>
        <div className="share" style={{ marginTop: '.6rem' }}><i style={{ width: `${(got / list.length) * 100}%`, background: 'linear-gradient(90deg,var(--accent),var(--accent2))' }} /></div></div>
      <div className="badge-grid">
        {list.sort((a, b) => (b.done - a.done) || (b.cur / b.target - a.cur / a.target)).map(b => (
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
