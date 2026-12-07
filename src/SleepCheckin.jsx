import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { fromClock, clockOf, fmtSleep, fmtTime, needsCheckin, autoLine } from './sleepLog.js'
import { guessNight } from './sleepGuess.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

/** Bed + wake time pickers with a live duration. Used by the check-in and the Insights "Log a night" sheet. */
export function SleepTimes({ day, initial, onSave, onCancel, saveLabel = 'Save' }) {
  const [bed, setBed] = useState(initial ? clockOf(initial.bed) : '23:00')
  const [wake, setWake] = useState(initial ? clockOf(initial.wake) : '07:00')
  const r = fromClock(day, bed, wake)
  return (
    <form className="form sleep-times" onSubmit={e => { e.preventDefault(); if (r) onSave(r) }}>
      <div className="sleep-pickers">
        <label className="ed-field"><span>{tr("Went to bed")}</span><input type="time" value={bed} onChange={e => setBed(e.target.value)} /></label>
        <label className="ed-field"><span>{tr("Woke up")}</span><input type="time" value={wake} onChange={e => setWake(e.target.value)} /></label>
      </div>
      <div className="btn-row">
        <span className="grow muted small sleep-len" aria-live="polite">{r ? fmtSleep(r.ms) : tr("Check the times")}</span>
        {onCancel && <button type="button" className="ghost small-btn" onClick={onCancel}>{tr("Cancel")}</button>}
        <button type="submit" className="primary small-btn" disabled={!r}>{saveLabel}</button>
      </div>
    </form>
  )
}

/** Morning check-in on Today. A confident phone guess saves itself and shows one line until noon (with Fix);
 *  anything else asks: confirm the best guess (phone, else your usual night) in one tap, or adjust it. */
export default function SleepCheckin() {
  const { sleep, phone, settings, updateSettings, setSleepEntry } = useData()
  const { toast } = useUX()
  const [adjust, setAdjust] = useState(false)
  const today = dayKey(), hour = new Date().getHours()
  const ask = needsCheckin(sleep, today, hour, settings.sleepSkip)
  const prev = dayKey(addDays(parseKey(today), -1))
  const est = ask ? guessNight({ prevDay: phone?.days?.[prev], day: phone?.days?.[today], sleep, today }) : null
  const sure = est?.confident ? est : null

  // save a confident guess once per night; marking the day keeps a removed night from coming back
  useEffect(() => {
    if (!sure) return
    setSleepEntry(today, { bed: sure.bed, wake: sure.wake, ms: sure.ms, source: 'auto', confirmed: true })
    updateSettings({ sleepSkip: today })
  }, [sure?.bed, sure?.wake, today]) // eslint-disable-line react-hooks/exhaustive-deps

  const line = autoLine(sleep, today, hour)
  if (!line && (!ask || sure)) return null

  const save = (r, source) => {
    const was = sleep[today] || null
    setSleepEntry(today, { bed: r.bed, wake: r.wake, ms: r.ms, source, confirmed: true })
    haptic(); setAdjust(false)
    toast(tr("{v1} {v2} of sleep", { v1: was ? 'Updated to' : 'Logged', v2: fmtSleep(r.ms) }), { icon: '🌙', action: { label: 'Undo', onClick: () => setSleepEntry(today, was) } })
  }

  if (line && !adjust) return (
    <div className="sleep-line">
      <span className="sleep-moon" aria-hidden="true">🌙</span>
      <span className="grow sleep-line-text">{tr("Slept {v1}", { v1: fmtSleep(line.ms) })} <span className="muted">· {fmtTime(line.bed)}–{fmtTime(line.wake)}</span></span>
      <button type="button" className="link" onClick={() => setAdjust(true)} aria-label={tr("Fix last night's sleep")}>{tr("Fix")}</button>
    </div>
  )
  if (line) return (
    <div className="card sleep-card" role="group" aria-label={tr("Fix last night's sleep")}>
      <b>{tr("Fix last night's sleep")}</b>
      <SleepTimes day={today} initial={line} saveLabel="Update" onSave={r => save(r, 'manual')} onCancel={() => setAdjust(false)} />
    </div>
  )

  const skip = () => {
    const was = settings.sleepSkip
    updateSettings({ sleepSkip: today })
    toast(tr("Skipped for today"), { action: { label: 'Undo', onClick: () => updateSettings({ sleepSkip: was ?? null }) } })
  }

  return (
    <div className="card sleep-card" role="group" aria-label={tr("Last night's sleep")}>
      <div className="sleep-head">
        <span className="sleep-moon" aria-hidden="true">🌙</span>
        <div className="grow">
          {est && !adjust
            ? <><b>{tr("Slept about {v1}?", { v1: fmtSleep(est.ms) })}</b><span className="muted small block">{tr("{v1} to {v2}", { v1: fmtTime(est.bed), v2: fmtTime(est.wake) })}{est.source === 'usual' ? tr(" · your usual night") : ''}</span></>
            : <><b>{tr("How long did you sleep?")}</b><span className="muted small block">{est ? tr("Set the times that feel right") : tr("Add when you went to bed and woke up")}</span></>}
        </div>
        <button type="button" className="icon-btn sleep-skip" onClick={skip} aria-label={tr("Skip sleep check-in for today")}><Icon name="x" size={18} /></button>
      </div>
      {est && !adjust
        ? <div className="btn-row">
            <button type="button" className="primary small-btn grow" onClick={() => save(est, est.source)}>{tr("Yes")}</button>
            <button type="button" className="ghost small-btn grow" onClick={() => setAdjust(true)}>{tr("Adjust")}</button>
          </div>
        : <SleepTimes day={today} initial={est} onSave={r => save(r, 'manual')} onCancel={est ? () => setAdjust(false) : null} />}
    </div>
  )
}
