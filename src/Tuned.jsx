import { useEffect, useMemo, useRef } from 'react'
import { useData } from './data.jsx'
import { applyChange, proposals } from './adapt.js'
import { useUX } from './ux.jsx'

const useProposals = d => useMemo(() => proposals(d), [d.habits, d.settings, d.minutesByDay, d.focus, d.phone, d.adapt]) // eslint-disable-line react-hooks/exhaustive-deps

/** Headless, mounted once in App: with Auto-tune on, applies at most one change per day, quietly, and says so. */
export function AutoTune() {
  const d = useData()
  const { toast } = useUX()
  const list = useProposals(d)
  const auto = !!d.settings.autoTune
  const applied = useRef(new Set())
  useEffect(() => {
    if (!auto || !list.length) return
    const today = new Date().toDateString()
    if ((d.adapt?.log || []).some(e => e.auto && new Date(e.ts).toDateString() === today)) return
    const p = list[0]
    if (applied.current.has(p.id)) return
    applied.current.add(p.id)
    applyChange(d, p.apply)
    d.adaptLog({ id: p.id, title: p.title, icon: p.icon, undo: p.undo, auto: true })
    d.adaptDismiss(p.id)
    toast(`Auto-tuned: ${p.title}`, { icon: p.icon, ms: 4000 })
  }, [auto, list]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/**
 * "Tuned for you": small adjustments based on how you've actually been doing (adapt.js).
 * With Auto-tune on, they're applied automatically and listed here with an Undo.
 */
export default function TunedCard() {
  const d = useData()
  const { toast } = useUX()
  const list = useProposals(d)
  const auto = !!d.settings.autoTune
  const apply = p => {
    applyChange(d, p.apply)
    d.adaptLog({ id: p.id, title: p.title, icon: p.icon, undo: p.undo, auto: false })
    d.adaptDismiss(p.id) // don't propose the same thing again right away
    toast('Tuned. You can undo it here.', { icon: p.icon })
  }
  const undo = e => { applyChange(d, e.undo); d.adaptMarkUndone(e.ts); toast('Changed back', { icon: '↩️' }) }

  const recent = (d.adapt?.log || []).filter(e => !e.undone && e.undo && Date.now() - e.ts < 7 * 864e5).slice(-2).reverse()
  const shown = auto ? [] : list.slice(0, 2)
  if (!shown.length && !recent.length) return null

  return (
    <div className="card tuned">
      <div className="row-between"><b>✨ Tuned for you</b>
        <button className="link small" onClick={() => d.updateSettings({ autoTune: !auto })}>{auto ? 'Auto-tune on' : 'Auto-tune off'}</button></div>
      {shown.map(p => (
        <div key={p.id} className="tune">
          <span className="tune-icon">{p.icon}</span>
          <div className="grow"><b>{p.title}</b><div className="muted small">{p.why}</div>
            <div className="tune-actions"><button className="primary small-btn" onClick={() => apply(p)}>Apply</button>
              <button className="ghost small-btn" onClick={() => d.adaptDismiss(p.id)}>Not now</button></div></div>
        </div>
      ))}
      {recent.map(e => (
        <div key={e.ts} className="tune done">
          <span className="tune-icon">{e.icon}</span>
          <div className="grow"><span className="small">{e.title}</span><div className="muted small">{e.auto ? 'Auto-tuned' : 'Applied'} {new Date(e.ts).toLocaleDateString(undefined, { weekday: 'short' })}</div></div>
          <button className="link small" onClick={() => undo(e)}>Undo</button>
        </div>
      ))}
    </div>
  )
}
