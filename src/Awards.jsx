import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { evaluateBadges } from './badges.js'
import { parseKey } from './store.js'
import { Sheet } from './ui.jsx'
import { tr } from './i18n.js'

/** Achievements: one row with the count; the full grid opens in a sheet (unlocked first, newest first, then the closest next ones) */
export default function Awards() {
  const d = useData()
  const [open, setOpen] = useState(false)
  const list = useMemo(() => evaluateBadges(d).sort((a, b) => (b.done - a.done) || (b.done ? (b.at || '').localeCompare(a.at || '') : b.cur / b.target - a.cur / a.target)), [d])
  const got = list.filter(b => b.done).length
  return <>
    <button type="button" className="card rv-awards" onClick={() => setOpen(true)} aria-label={tr("Achievements, {got} of {list_length} unlocked. See all", { got, list_length: list.length })}>
      <span className="big-emoji" aria-hidden="true">🏅</span><b className="grow">{tr("Achievements")} <span className="muted">{got}/{list.length}</span></b><span className="link">{tr("See all")}</span>
    </button>
    {open && <Sheet title={tr("Achievements · {got}/{list_length}", { got, list_length: list.length })} onClose={() => setOpen(false)} tall>
      <div className="share awards-bar"><i style={{ width: `${(got / list.length) * 100}%`, background: 'linear-gradient(90deg,var(--accent),var(--accent2))' }} /></div>
      <div className="badge-grid">
        {list.map(b => (
          <div key={b.id} className={`card badge ${b.done ? 'got' : ''}`}>
            <div className="badge-icon">{b.icon}</div>
            <b>{b.title}</b>
            <span className="muted small">{b.desc}</span>
            {b.done ? <span className="badge-date">{b.at ? parseKey(b.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : tr("Unlocked")}</span>
              : <div className="badge-prog"><div className="share"><i style={{ width: `${(b.cur / b.target) * 100}%`, background: 'var(--accent)' }} /></div><small className="muted">{b.cur}/{b.target}</small></div>}
          </div>
        ))}
      </div>
    </Sheet>}
  </>
}
