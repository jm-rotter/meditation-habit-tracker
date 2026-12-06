import { useEffect, useMemo, useRef } from 'react'
import { useData } from './data.jsx'
import { applyChange, proposals } from './adapt.js'
import { pickAutoTune, revertTune } from './autoTune.js'
import { useUX } from './ux.jsx'

/** Headless, mounted once in App: with Auto-tune on, applies at most one change per day and says so, with Undo. */
export function AutoTune() {
  const d = useData()
  const { toast } = useUX()
  const list = useMemo(() => proposals(d), [d.habits, d.settings, d.minutesByDay, d.focus, d.phone, d.adapt]) // eslint-disable-line react-hooks/exhaustive-deps
  const auto = !!d.settings.autoTune
  const applied = useRef(new Set())
  useEffect(() => {
    const p = auto && pickAutoTune(list, d.adapt?.log)
    if (!p || applied.current.has(p.id)) return
    applied.current.add(p.id)
    const ts = Date.now()
    applyChange(d, p.apply)
    d.adaptLog({ ts, id: p.id, title: p.title, icon: p.icon, undo: p.undo, auto: true })
    d.adaptDismiss(p.id)
    toast(`Auto-tuned: ${p.title}`, { icon: p.icon, ms: 6000, action: { label: 'Undo', onClick: () => revertTune(d, p, ts) } })
  }, [auto, list]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
