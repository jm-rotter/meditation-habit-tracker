import { useRef, useState } from 'react'
import { Sheet } from './ui.jsx'
import Icon from './Icon.jsx'
import { dateOf, dayFor, fmtDay, keyOf } from './taskDates.js'
import { applyPick, canSomeday, moveOptions } from './moveDay.js'
import { tr } from './i18n.js'

const ICON = { tomorrow: 'sun', weekend: 'lotus', nextweek: 'calendar' }
const wd = d => d.toLocaleDateString(undefined, { weekday: 'short' })
/** 'Mon' for tomorrow, 'Sat 12 Dec' otherwise (plus the year when it isn't this year's) */
function when(k, today, short) {
  const d = dateOf(k)
  if (short) return wd(d)
  const s = `${wd(d)} ${d.getDate()} ${d.toLocaleDateString(undefined, { month: 'short' })}`
  return d.getFullYear() === dateOf(today).getFullYear() ? s : `${s} ${d.getFullYear()}`
}

/** "Move to…": Tomorrow, This weekend, Next week, a picked date or Someday. onPick(day | null) */
export default function MoveSheet({ task, onPick, onClose }) {
  const today = keyOf()
  const input = useRef(null)
  const [bad, setBad] = useState(false)
  const cur = dayFor(task)
  const pick = e => {
    const v = e.target.value, day = applyPick(v, today)
    setBad(!day && !!v && v < today && v.slice(0, 2) === today.slice(0, 2)) // a past day, not a year still being typed
    if (day) onPick(day)
  }
  const openPicker = e => {
    if (e.target === input.current) return
    try { input.current?.showPicker() } catch { input.current?.focus() }
  }
  return (
    <Sheet title={tr("Move to…")} onClose={onClose}>
      <p className="mv-sub muted"><span className="mv-t">{task.title}</span>{cur && <span className="mv-cur">· {fmtDay(cur, today, { long: true })}</span>}</p>
      <div className="mv-list">
        {moveOptions(today).map((o, i) => {
          const date = when(o.day, today, o.id === 'tomorrow')
          return (
            <button key={o.id} type="button" className={`mv-opt ${cur === o.day ? 'cur' : ''}`} onClick={() => onPick(o.day)}
              aria-label={`${o.label} · ${date}`} autoFocus={i === 0}>
              <Icon name={ICON[o.id]} size={20} /><b>{o.label}</b><span className="mv-day">{date}</span>
            </button>
          )
        })}
        <label className="mv-opt mv-pick" onClick={openPicker}>
          <Icon name="edit" size={20} /><b>{tr("Pick a date")}</b>
          <input ref={input} type="date" min={today} aria-label={tr("Pick a date")} onChange={pick} />
        </label>
        {bad && <p className="mv-hint small" role="status">{tr("Pick today or a later day.")}</p>}
        {canSomeday(task) && (
          <button type="button" className="mv-opt" onClick={() => onPick(null)} aria-label={tr("Someday · no date")}>
            <Icon name="inbox" size={20} /><b>{tr("Someday")}</b><span className="mv-day">{tr("No date")}</span>
          </button>
        )}
      </div>
    </Sheet>
  )
}
