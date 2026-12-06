import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { Sheet } from './ui.jsx'
import { haptic, useUX } from './ux.jsx'
import { dayKey } from './store.js'
import { fmtDay, plusDays, repeatLabel } from './taskDates.js'
import { countsText, decisionPatch, mergeCounts, planShutdown, shutdownCounts, tomorrowPicks } from './shutdown.js'
import Icon from './Icon.jsx'

const STEPS = ['Decide', 'Top 3', 'Reflect']
const MAX = 3, SHOW = 6
const WENT_WELL = 'One thing that went well'

const verdict = (d, today) => ({
  tomorrow: ['moon', 'Tomorrow'], day: ['calendar', fmtDay(d.day, today)], someday: ['inbox', 'Someday'],
  done: ['check', 'Done'], delete: ['trash', 'Deleted'],
})[d.kind]
const meta = (t, today) => [t.due && t.due < today ? 'Overdue' : t.due === today ? 'Due today' : '', repeatLabel(t.repeat)].filter(Boolean).join(' · ')
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

/** one leftover task: five choices, or a one-line summary with Undo once decided */
function DecideRow({ t, d, today, onDecide }) {
  const [picking, setPicking] = useState(false)
  const input = useRef(null)
  const tmr = plusDays(today, 1)
  useEffect(() => { if (picking) try { input.current?.showPicker?.() } catch { /* needs a user gesture on some browsers */ } }, [picking])
  if (d) {
    const [icon, label] = verdict(d, today)
    return (
      <li className={`sd-row decided k-${d.kind}`}>
        <Icon name={icon} size={16} />
        <span className="grow sd-sum"><span className="sd-t">{t.title}</span><span className="sd-v">· {label}</span></span>
        <button type="button" className="link small" aria-label={`Undo: ${t.title}`} onClick={() => onDecide(t.id, null)}>Undo</button>
      </li>
    )
  }
  const m = meta(t, today)
  return (
    <li className="sd-row">
      <div className="sd-head">
        <div className="grow"><span className="sd-t">{t.title}</span>{m && <span className={`small block ${t.due && t.due <= today ? 'late' : 'muted'}`}>{m}</span>}</div>
        <button type="button" className="icon-btn sm sd-ico ok" aria-label={`Done: ${t.title}`} title="Done" onClick={() => onDecide(t.id, { kind: 'done' })}><Icon name="check" size={17} stroke={2.6} /></button>
        <button type="button" className="icon-btn sm sd-ico del" aria-label={`Delete: ${t.title}`} title="Delete" onClick={() => onDecide(t.id, { kind: 'delete' })}><Icon name="trash" size={16} /></button>
      </div>
      {picking ? (
        <div className="sd-acts">
          <input ref={input} type="date" className="sd-date" min={tmr} autoFocus aria-label={`Pick day: ${t.title}`}
            onChange={e => { const day = e.target.value; if (decisionPatch(t, { kind: 'day', day }, today)) { onDecide(t.id, { kind: 'day', day }); setPicking(false) } }} />
          <button type="button" className="link small" onClick={() => setPicking(false)}>Cancel</button>
        </div>
      ) : (
        <div className="sd-acts" role="group" aria-label={`Decide: ${t.title}`}>
          <button type="button" className="chip sd-act" aria-label={`Tomorrow: ${t.title}`} onClick={() => onDecide(t.id, { kind: 'tomorrow' })}>Tomorrow</button>
          <button type="button" className="chip sd-act" aria-label={`Pick day: ${t.title}`} onClick={() => setPicking(true)}>Pick day</button>
          {!t.repeat && <button type="button" className="chip sd-act" aria-label={`Someday: ${t.title}`} onClick={() => onDecide(t.id, { kind: 'someday' })}>Someday</button>}
        </div>
      )}
    </li>
  )
}

/**
 * Evening shutdown: 1) decide every unfinished task (written in one batch with one Undo),
 * 2) pick tomorrow's top 3, 3) one line on what went well. Saves settings.taskShutdown = today.
 */
export default function Shutdown({ list, today, onClose }) {
  const { tasks, moods, settings, toggleTask, updateTask, removeTask, planTasks, restoreTasks, addJournal, updateSettings } = useData()
  const { toast } = useUX()
  const [step, setStep] = useState(0)
  const [ids] = useState(() => list.map(t => t.id)) // the rows stay put while you decide
  const [dec, setDec] = useState({})
  const [applied, setApplied] = useState(null) // { snaps, counts, movedIds }
  const [chosen, setChosen] = useState([])
  const planned = useRef(0) // how many were planned for tomorrow in step 2
  const [note, setNote] = useState('')
  const tmr = plusDays(today, 1)
  const lastApply = useRef(null) // which apply the newest toast's Undo belongs to
  const finished = useRef(false) // finish() has already added this run's counts to the day's sum

  const byId = useMemo(() => new Map(tasks.map(t => [t.id, t])), [tasks])
  const rows = ids.map(id => byId.get(id)).filter(t => t && !t.done)
  const plan = planShutdown(rows, dec, today)
  const open = rows.filter(t => !dec[t.id]).length
  const picks = useMemo(() => (step === 1 ? tomorrowPicks(tasks, today, applied?.movedIds) : []), [step, tasks, today, applied])
  const shownPicks = picks.filter((t, i) => i < SHOW || chosen.includes(t.id))

  const decide = (id, d) => { setDec(m => { const n = { ...m }; if (d) n[id] = d; else delete n[id]; return n }); haptic(d ? 8 : 4) }
  const allTomorrow = () => { setDec(m => Object.fromEntries([...rows.filter(t => !m[t.id]).map(t => [t.id, { kind: 'tomorrow' }]), ...Object.entries(m)])); haptic(10) }
  const toTop3 = (a) => {
    const picks0 = tomorrowPicks(tasks, today, a.movedIds)
    setChosen(a.movedIds.filter(id => picks0.some(t => t.id === id)).slice(0, MAX))
    setApplied(a); setStep(1)
  }

  const apply = () => {
    if (!plan.length) return toTop3({ snaps: [], counts: shutdownCounts([]), movedIds: [] })
    const snaps = plan.map(([t]) => t)
    for (const [t, , p] of plan) {
      if (p === 'done') toggleTask(t.id) // repeating tasks roll forward, like useTaskOps().complete
      else if (p === 'delete') removeTask(t.id)
      else updateTask(t.id, p)
    }
    const counts = shutdownCounts(plan)
    const movedIds = plan.filter(([, d]) => d.kind === 'tomorrow' || (d.kind === 'day' && d.day === tmr)).map(([t]) => t.id)
    haptic(16)
    const token = {}
    lastApply.current = token
    const undo = () => {
      // an older toast (superseded by the in-sheet Undo or a later apply) does nothing, so two Undos never disagree
      if (lastApply.current !== token) return
      restoreTasks(snaps); haptic(8)
      lastApply.current = 'undone' // the summary no longer counts these, even if the sheet is already closed
      if (finished.current) updateSettings(s => (s.taskShutdown === today ? { taskShutdownSum: mergeCounts(s.taskShutdownSum, counts, -1) } : {}))
      // sheet still open: forget the moves too, so 'Plan N for tomorrow' can't put them back
      setApplied(a => a && { ...a, snaps: [], counts: shutdownCounts([]), movedIds: [] })
      setChosen(c => c.filter(id => !movedIds.includes(id)))
    }
    toast(`Day sorted · ${countsText(counts)}`, { icon: '🌙', ms: 8000, action: { label: 'Undo', onClick: undo } })
    toTop3({ snaps, counts, movedIds })
  }
  const undoApply = () => { restoreTasks(applied.snaps); lastApply.current = null; setApplied(null); setStep(0); haptic(8) }

  const toggleChosen = id => setChosen(c => (c.includes(id) ? c.filter(x => x !== id) : c.length < MAX ? [...c, id] : c))
  const planChosen = () => { if (chosen.length) { planTasks(chosen, tmr); haptic(12) } planned.current = chosen.length; setStep(2) }

  const finish = () => {
    const text = note.trim()
    if (text) addJournal({ prompt: WENT_WELL, text, mood: moods[dayKey()] || null })
    const counts = lastApply.current === 'undone' ? shutdownCounts([]) : applied?.counts || shutdownCounts([])
    // a second shutdown on the same day adds to the first one's numbers
    const base = settings.taskShutdown === today ? settings.taskShutdownSum : null
    updateSettings({ taskShutdown: today, taskShutdownSum: mergeCounts(base, { ...counts, planned: planned.current }) })
    finished.current = true
    haptic(18)
    onClose()
  }
  // closing after the decisions are applied still closes the day; before that it changes nothing
  const close = () => (step > 0 ? finish() : onClose())

  return (
    <Sheet title="Shut down the day" onClose={close} tall>
      <div className="sd">
        <ol className="sd-steps">
          {STEPS.map((s, i) => <li key={s} className={i === step ? 'on' : i < step ? 'past' : ''} aria-current={i === step ? 'step' : undefined}><i>{i < step ? '✓' : i + 1}</i>{s}</li>)}
        </ol>

        {step === 0 && <>
          {rows.length ? <>
            <div className="row-between sd-intro">
              <p className="muted small">{plural(rows.length, 'task')} left from today. Decide each one; nothing changes until you apply.</p>
              {open > 1 && <button type="button" className="link small" onClick={allTomorrow}>All to tomorrow</button>}
            </div>
            <ul className="sd-list">{rows.map(t => <DecideRow key={t.id} t={t} d={dec[t.id]} today={today} onDecide={decide} />)}</ul>
          </> : <p className="sd-empty muted">Nothing left on today. Nice work.</p>}
          <div className="btn-row sd-foot">
            {plan.length
              ? <button type="button" className="primary grow small-btn" onClick={apply}>Apply {plural(plan.length, 'decision')}</button>
              : <button type="button" className="ghost grow small-btn" onClick={apply}>{rows.length ? 'Skip' : 'Next'}</button>}
          </div>
          {plan.length > 0 && open > 0 && <p className="muted small center sd-note">{open} undecided will stay on today as they are.</p>}
        </>}

        {step === 1 && <>
          {applied?.snaps.length > 0 && (
            <div className="sd-done small"><Icon name="check" size={15} stroke={2.6} /><span className="grow">{countsText(applied.counts)}</span>
              <button type="button" className="link small" onClick={undoApply}>Undo</button></div>
          )}
          <p className="muted small">Pick up to 3 things for tomorrow. They’ll be waiting as your plan in the morning.</p>
          {shownPicks.length ? (
            <div className="plan-list" role="group" aria-label="Tomorrow’s top 3">
              {shownPicks.map(t => {
                const on = chosen.includes(t.id), full = !on && chosen.length >= MAX
                const m = applied?.movedIds.includes(t.id) ? 'Moved from today' : t.due && t.due <= tmr ? (t.due < tmr ? 'Overdue' : 'Due tomorrow') : ''
                return (
                  <button type="button" key={t.id} className={`plan-row ${on ? 'on' : ''}`} aria-pressed={on} disabled={full} onClick={() => toggleChosen(t.id)}>
                    <span className={`plan-tog q-${quadrantOf(t)}`}><Icon name="check" size={13} stroke={3} /></span>
                    <span className="grow"><span className="sd-t">{t.title}</span>{m && <span className="small muted block">{m}</span>}</span>
                  </button>
                )
              })}
            </div>
          ) : <p className="sd-empty muted">Nothing waiting. Tomorrow starts with a clean slate.</p>}
          <div className="btn-row sd-foot">
            {shownPicks.length > 0 && <button type="button" className="ghost small-btn" onClick={() => { setChosen([]); planned.current = 0; setStep(2) }}>Skip</button>}
            <button type="button" className="primary grow small-btn" onClick={planChosen}>{chosen.length ? `Plan ${chosen.length} for tomorrow` : 'Next'}</button>
          </div>
        </>}

        {step === 2 && <>
          <label className="field">
            <b>{WENT_WELL}</b>
            <input value={note} onChange={e => setNote(e.target.value)} maxLength={280} placeholder="A small win counts" autoFocus
              onKeyDown={e => e.key === 'Enter' && finish()} />
          </label>
          <p className="muted small">Optional. It’s saved to your journal; leave it empty to skip.</p>
          <div className="btn-row sd-foot">
            <button type="button" className="primary grow small-btn" onClick={finish}><Icon name="moon" size={15} /> Close the day</button>
          </div>
        </>}
      </div>
    </Sheet>
  )
}
