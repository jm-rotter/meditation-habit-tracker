// 7-day strip for Upcoming: each day's planned load (bar) and task count; tap a day to filter the list.
import { dateOf } from './taskDates.js'
import { tr } from './i18n.js'

const CAP = 240
const initial = k => dateOf(k).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)

export default function WeekStrip({ week, sel, onSel, today, capacityMin = CAP }) {
  return (
    <div className="wk-strip" role="group" aria-label={tr("Next 7 days")}>
      {week.map(w => {
        const on = sel === w.day, over = w.mins > capacityMin
        const label = `${dateOf(w.day).toLocaleDateString(undefined, { weekday: 'long' })}${w.day === today ? ' (today)' : ''}: ${w.count} ${w.count === 1 ? 'task' : 'tasks'}${over ? ', over capacity' : ''}`
        return (
          <button key={w.day} type="button" className={`wk-day ${on ? 'on' : ''} ${over ? 'over' : ''}`} aria-pressed={on} aria-label={label} onClick={() => onSel(on ? null : w.day)}>
            <span className="wk-name">{initial(w.day)}</span>
            <span className="wk-bar" aria-hidden="true"><i style={{ height: `${Math.min(100, Math.round((w.mins / capacityMin) * 100))}%` }} /></span>
            <span className="wk-n">{w.count || '·'}</span>
          </button>
        )
      })}
    </div>
  )
}
