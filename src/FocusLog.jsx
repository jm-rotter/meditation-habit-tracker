import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { Sheet, Empty } from './ui.jsx'
import Icon from './Icon.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { fmtDay } from './taskDates.js'
import { clock, fmtSpan, hhmm } from './timelog.js'
import { lastDays, groupByDay, weekSummary, entryFromForm, entryTs } from './focusLog.js'
import { tr } from './i18n.js'

const rangeLabel = keys => {
  const f = k => parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${f(keys[0])} – ${f(keys[6])}`
}
const deltaText = d => (d === 0 ? 'same as the 7 days before' : `${d > 0 ? '+' : '−'}${fmtSpan(Math.abs(d) * 60000)} vs the 7 days before`)

function SessionSheet({ entry, tasks, onClose, onSave, onDelete }) {
  const today = dayKey()
  const isNew = !entry
  const end = entry ? entryTs(entry) : Date.now()
  const [minutes, setMinutes] = useState(entry?.minutes || 25)
  const [dateKey, setDate] = useState(entry?.date || today)
  const [endHM, setEnd] = useState(hhmm(end))
  const [taskId, setTaskId] = useState(entry?.taskId || '')
  const picks = useMemo(() => [...tasks].sort((a, b) => (a.doneAt ? 1 : 0) - (b.doneAt ? 1 : 0)), [tasks])
  const deleted = taskId && !tasks.some(t => t.id === taskId)
  const built = entryFromForm({ minutes, dateKey, endHM, taskId: taskId || null, tasks, keepLabel: entry?.label })
  return (
    <Sheet title={isNew ? tr("Log a session") : tr("Focus session")} onClose={onClose}>
      <div className="form">
        <label className="field">{tr("Minutes (1–240)")}<input type="number" inputMode="numeric" min="1" max="240" value={minutes} onChange={e => setMinutes(e.target.value)} />
        </label>
        <div className="fl-pair">
          {isNew && <label className="field">{tr("Day")}<input type="date" value={dateKey} min={dayKey(addDays(new Date(), -14))} max={today} onChange={e => e.target.value && setDate(e.target.value)} />
          </label>}
          <label className="field">{tr("Ended at")}<input type="time" value={endHM} onChange={e => setEnd(e.target.value)} />
          </label>
        </div>
        <label className="field">{tr("Task")}<select value={taskId} onChange={e => setTaskId(e.target.value)}>
            <option value="">{tr("No task")}</option>
            {deleted && <option value={taskId}>{tr("{entry_label} (deleted)", { entry_label: entry.label })}</option>}
            {picks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
        {!built && <p className="muted small" role="status">{tr("Pick an end time that has already passed.")}</p>}
        <div className="btn-row">
          {!isNew && <button type="button" className="danger" onClick={onDelete}><Icon name="trash" size={18} /> {tr("Delete")}</button>}
          <button type="button" className="primary grow" disabled={!built} onClick={() => onSave(built)}>{isNew ? tr("Log session") : tr("Save")}</button>
        </div>
      </div>
    </Sheet>
  )
}

/** the focus log for a rolling 7 days (older windows with ‹ ›); editing swaps to the session sheet */
export default function FocusLogSheet({ onClose }) {
  const { focus, tasks, addFocus, updateFocus, removeFocus, restoreFocus } = useData()
  const { toast } = useUX()
  const [off, setOff] = useState(0)
  const [sheet, setSheet] = useState(null) // null | 'new' | entry
  const today = dayKey()
  const keys = useMemo(() => lastDays(dayKey(addDays(parseKey(today), -7 * off)), 7), [off, today])
  const prevKeys = useMemo(() => lastDays(dayKey(addDays(parseKey(today), -7 * (off + 1))), 7), [off, today])
  const days = useMemo(() => groupByDay(focus, keys), [focus, keys])
  const sum = useMemo(() => weekSummary(focus, tasks, keys, prevKeys), [focus, tasks, keys, prevKeys])
  const titleOf = f => tasks.find(t => t.id === f.taskId)?.title || f.label || 'Focus'
  const close = () => setSheet(null)

  const save = built => {
    if (sheet === 'new') {
      addFocus(built)
      toast(tr("Logged {built_minutes}m", { built_minutes: built.minutes }), { icon: '⏱️' })
      setOff(0)
    } else {
      updateFocus(sheet, { minutes: built.minutes, taskId: built.taskId, label: built.label, ts: built.ts, date: built.date })
      toast(tr("Session updated"), { icon: '✅' })
    }
    close()
  }
  const del = f => {
    removeFocus(f)
    close()
    toast(tr("Session deleted"), { icon: '🗑️', action: { label: 'Undo', onClick: () => restoreFocus(f) } })
  }

  if (sheet) return <SessionSheet key={sheet === 'new' ? 'new' : (sheet.id || 'e')} entry={sheet === 'new' ? null : sheet} tasks={tasks} onClose={close} onSave={save} onDelete={() => del(sheet)} />
  return (
    <Sheet title={tr("Focus log")} onClose={onClose}>
      <div className="fl">
        <div className="fl-head">
          <div className="fl-weeknav">
            <button type="button" className="icon-btn" onClick={() => setOff(off + 1)} aria-label={tr("Previous 7 days")}><span aria-hidden="true">‹</span></button>
            <b>{off === 0 ? tr("Last 7 days") : rangeLabel(keys)}</b>
            <button type="button" className="icon-btn" onClick={() => setOff(off - 1)} disabled={off === 0} aria-label={tr("Next 7 days")}><span aria-hidden="true">›</span></button>
          </div>
          {off === 0 && days.length > 0 && <button type="button" className="ghost small-btn" onClick={() => setSheet('new')}><Icon name="plus" size={16} /> {tr("Log a session")}</button>}
        </div>

        {sum.total > 0 && (
          <div className="card fl-sum">
            <div className="fl-total"><b className="serif">{fmtSpan(sum.total * 60000)}</b><span className="muted small">{deltaText(sum.delta)}</span></div>
            <div className="fl-top">
              {sum.top.map(t => <div key={t.taskId || t.title} className="fl-top-row"><span>{t.title}</span><span className="muted">{fmtSpan(t.minutes * 60000)}</span></div>)}
            </div>
          </div>
        )}

        {days.length === 0 ? <>
          <Empty icon="clock" title={tr("No focus in these 7 days")} text={tr("Rounds you finish show up here. Did some focus away from the app?")} />
          <div className="btn-row"><button type="button" className="primary grow" onClick={() => setSheet('new')}>{tr("Log a session")}</button></div>
        </> : days.map(d => (
          <div key={d.key} className="fl-day">
            <div className="row-between fl-day-head"><h3>{fmtDay(d.key)}</h3><span className="muted small">{fmtSpan(d.total * 60000)}</span></div>
            <div className="card list-card">
              {d.items.map((f, i) => {
                const e = entryTs(f)
                return (
                  <button type="button" key={f.id || `${d.key}-${i}`} className="row-item fl-row" onClick={() => setSheet(f)} aria-label={tr("Edit session: {v1}, {f_minutes} minutes", { v1: titleOf(f), f_minutes: f.minutes })}>
                    <div className="fl-main">
                      <b>{titleOf(f)}</b>
                      <span className="muted small">{f.ts ? `${clock(e - f.minutes * 60000)} – ${clock(e)}` : tr("Time not recorded")}{f.completed === false ? tr(" · stopped early") : ''}{f.auto ? tr(" · auto") : ''}</span>
                    </div>
                    <span className="fl-min">{f.minutes}m</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  )
}
