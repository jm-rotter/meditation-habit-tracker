import { useState } from 'react'
import { useData } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { MOODS } from './content.js'
import { addDays, dayKey, parseKey } from './store.js'
import { estimate, fromClock, clockOf, fmtSleep, fmtTime, needsCheckin } from './sleepLog.js'
import Icon from './Icon.jsx'

/** Bed + wake time pickers with a live duration. Used by the check-in and the Insights "Log a night" sheet. */
export function SleepTimes({ day, initial, onSave, onCancel, saveLabel = 'Save' }) {
  const [bed, setBed] = useState(initial ? clockOf(initial.bed) : '23:00')
  const [wake, setWake] = useState(initial ? clockOf(initial.wake) : '07:00')
  const r = fromClock(day, bed, wake)
  return (
    <form className="form sleep-times" onSubmit={e => { e.preventDefault(); if (r) onSave(r) }}>
      <div className="sleep-pickers">
        <label className="ed-field"><span>Went to bed</span><input type="time" value={bed} onChange={e => setBed(e.target.value)} /></label>
        <label className="ed-field"><span>Woke up</span><input type="time" value={wake} onChange={e => setWake(e.target.value)} /></label>
      </div>
      <div className="btn-row">
        <span className="grow muted small sleep-len" aria-live="polite">{r ? fmtSleep(r.ms) : 'Check the times'}</span>
        {onCancel && <button type="button" className="ghost small-btn" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="primary small-btn" disabled={!r}>{saveLabel}</button>
      </div>
    </form>
  )
}

/** Morning check-in on Today: confirm the phone's estimate in one tap, adjust it, or enter it by hand. */
export default function SleepCheckin() {
  const { sleep, phone, settings, updateSettings, setSleepEntry, moods, setMood } = useData()
  const { toast } = useUX()
  const [adjust, setAdjust] = useState(false)
  const today = dayKey()
  if (!needsCheckin(sleep, today, new Date().getHours(), settings.sleepSkip)) return null
  const prev = dayKey(addDays(parseKey(today), -1))
  const est = estimate(phone?.days?.[prev], phone?.days?.[today])
  const mood = moods[today]

  const save = (r, source) => {
    setSleepEntry(today, { bed: r.bed, wake: r.wake, ms: r.ms, source, confirmed: true })
    haptic(); setAdjust(false)
    toast(`Logged ${fmtSleep(r.ms)} of sleep`, { icon: '🌙', action: { label: 'Undo', onClick: () => setSleepEntry(today, null) } })
  }
  const skip = () => {
    const was = settings.sleepSkip
    updateSettings({ sleepSkip: today })
    toast('Skipped for today', { action: { label: 'Undo', onClick: () => updateSettings({ sleepSkip: was ?? null }) } })
  }

  return (
    <div className="card sleep-card" role="group" aria-label="Last night's sleep">
      <div className="sleep-head">
        <span className="sleep-moon" aria-hidden="true">🌙</span>
        <div className="grow">
          {est && !adjust
            ? <><b>Slept about {fmtSleep(est.ms)}?</b><span className="muted small block">{fmtTime(est.bed)} to {fmtTime(est.wake)}</span></>
            : <><b>How long did you sleep?</b><span className="muted small block">{est ? 'Set the times that feel right' : 'Add when you went to bed and woke up'}</span></>}
        </div>
        <button type="button" className="icon-btn sleep-skip" onClick={skip} aria-label="Skip sleep check-in for today"><Icon name="x" size={18} /></button>
      </div>
      {est && !adjust
        ? <div className="btn-row">
            <button type="button" className="primary small-btn grow" onClick={() => save(est, est.source)}>Yes</button>
            <button type="button" className="ghost small-btn grow" onClick={() => setAdjust(true)}>Adjust</button>
          </div>
        : <SleepTimes day={today} initial={est} onSave={r => save(r, 'manual')} onCancel={est ? () => setAdjust(false) : null} />}
      <div className="sleep-mood">
        <span className="muted small">Mood</span>
        {MOODS.map(([e, l], i) => (
          <button key={l} type="button" className={`sleep-mood-btn ${mood === i + 1 ? 'on' : ''}`} onClick={() => { setMood(i + 1); haptic() }} aria-label={`Mood: ${l}`} aria-pressed={mood === i + 1}>{e}</button>
        ))}
      </div>
    </div>
  )
}
