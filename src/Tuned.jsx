import { useEffect, useMemo, useRef } from 'react'
import { useData } from './data.jsx'
import { applyChange, proposals } from './adapt.js'
import { pickAutoTune, tunePrev } from './autoTune.js'
import { useAutoLog } from './AutoChanges.jsx'

/** Headless, mounted once in App: with Auto-tune on, applies at most one change per day and records it (Done for you, with Undo). */
export function AutoTune() {
  const d = useData()
  const { record } = useAutoLog()
  const list = useMemo(() => proposals(d), [d.habits, d.settings, d.minutesByDay, d.focus, d.phone, d.adapt]) // eslint-disable-line react-hooks/exhaustive-deps
  const auto = !!d.settings.autoTune
  const applied = useRef(new Set())
  useEffect(() => {
    const p = auto && pickAutoTune(list, d.adapt?.log)
    if (!p || applied.current.has(p.id)) return
    applied.current.add(p.id)
    const prev = tunePrev(d, p)
    applyChange(d, p.apply)
    d.adaptLog({ id: p.id, title: p.title, icon: p.icon, auto: true })
    d.adaptDismiss(p.id)
    record({ kind: 'tune', text: `Auto-tuned: ${p.title}`, prev })
  }, [auto, list]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
