import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { fmtSteps } from './steps.js'
import { stepSensor, steps as nativeSteps } from './native.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

let asked = false // the system dialog comes up by itself once per launch, after that only from Allow

/** Steps target (1,000–20,000) for a habit that ticks itself from the phone's step counter, plus the permission it needs. */
export default function StepsField({ value, onChange }) {
  const { stepDays, mergePhone } = useData()
  const [granted, setGranted] = useState(true)
  const got = ok => {
    setGranted(ok)
    if (ok) nativeSteps.getSamples().then(s => { if (s.length) mergePhone({ steps: s }) })
  }
  useEffect(() => {
    const check = () => {
      if (document.hidden) return
      nativeSteps.hasPermission().then(ok => {
        if (ok || asked) return got(ok)
        asked = true
        nativeSteps.requestPermission().then(got)
      })
    }
    check()
    document.addEventListener('visibilitychange', check) // back from app settings
    return () => document.removeEventListener('visibilitychange', check)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const today = stepDays[dayKey()]
  return (
    <div className="auto-cfg">
      {!granted && stepSensor && <div className="auto-need"><span className="grow">{tr("Needs activity permission")}</span>
        <button type="button" className="ghost small-btn" onClick={() => nativeSteps.requestPermission(true).then(got)}>{tr("Allow")}</button></div>}
      <div className="auto-step"><span className="muted small">{tr("Steps a day")}</span><div className="stepper">
        <button type="button" className="icon-btn" disabled={value <= 1000} onClick={() => onChange(Math.max(1000, value - 1000))} aria-label={tr("Fewer steps")}>−</button>
        <b aria-live="polite">{fmtSteps(value)}</b>
        <button type="button" className="icon-btn" disabled={value >= 20000} onClick={() => onChange(Math.min(20000, value + 1000))} aria-label={tr("More steps")}><Icon name="plus" size={18} stroke={2.4} /></button>
      </div></div>
      {granted && today != null && <p className="muted small">{tr("{v1} steps so far today.", { v1: fmtSteps(today) })}</p>}
    </div>
  )
}
