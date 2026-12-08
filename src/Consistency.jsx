import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { Empty, Segmented, Sheet } from './ui.jsx'
import { consistencyRows, sortRows, summarize, weekStrip, heatCells, yearCells, steadyWeeks, dayLine } from './consistency.js'
import { weekStartOf } from './habitStats.js'
import { dayKey, fmtMin } from './store.js'
import YearGrid from './YearGrid.jsx'
import { HabitSheet } from './Habits.jsx'
import { tr } from './i18n.js'

const RANGES = { '7 days': 7, '30 days': 30, '90 days': 90 }
const ARROW = { up: ['↑', 'up on the period before'], down: ['↓', 'down on the period before'], flat: ['→', 'steady against the period before'] }
const shade = v => ({ '--s': v == null ? 0 : Math.max(0.12, v) })

/** the whole year of habits, one square a day, shaded by the share of due habits done */
function Year() {
  const d = useData()
  const [pick, setPick] = useState(null)
  const [adding, setAdding] = useState(false)
  const today = dayKey(), weekStart = weekStartOf(d.settings)
  const cells = useMemo(() => yearCells({ habits: d.habits, habitDone: d.habitDone, today, weekStart }), [d.habits, d.habitDone, today, weekStart])
  const byKey = useMemo(() => new Map(cells.map(c => [c.k, c])), [cells])
  const line = k => dayLine(k, { score: byKey.get(k)?.due ? byKey.get(k) : null, focus: d.focusByDay[k], mood: d.moods[k] })
  const { steady, of } = steadyWeeks(cells)
  return (
    <>
      <h2 className="section">{tr("Your year")}</h2>
      {d.habits.length ? <div className="card cy-card">
        <YearGrid cells={cells} weekStart={weekStart} label={tr("Habits done each day, last 12 months")} labelOf={c => line(c.k)} picked={pick} onPick={setPick} />
        {pick && <p className="cy-day small" aria-live="polite">{line(pick)}</p>}
        <p className="muted small">{of ? tr("Steady weeks: {steady} of the last {of}", { steady, of }) : tr("Steady weeks show here after your first full week.")}</p>
      </div> : <div className="card cy-card"><Empty icon="lotus" title={tr("Your year starts with one habit")} text={tr("Each day here fills in as you tick your habits.")}
        action={<button type="button" className="primary" onClick={() => setAdding(true)}>{tr("Add a habit")}</button>} /></div>}
      {adding && <HabitSheet habit={null} onClose={() => setAdding(false)} />}
    </>
  )
}

/** every habit and life row with any data (unsorted), plus the week start they were built with */
export function useConsistencyRows() {
  const d = useData()
  const weekStart = weekStartOf(d.settings)
  const rows = consistencyRows({
    today: dayKey(), habits: d.habits, habitDone: d.habitDone, sleep: d.sleep, moods: d.moods, focusByDay: d.focusByDay,
    tasks: d.tasks, phoneDays: d.phone.days, journal: d.journal, settings: d.settings, weekStart,
  })
  return { rows, weekStart }
}

function Rows({ focusId }) {
  const { sessions } = useData()
  const [range, setRange] = useState('30 days')
  const [open, setOpen] = useState(focusId || null)
  const days = RANGES[range], c = useConsistencyRows(), weekStart = c.weekStart
  const rows = sortRows(c.rows, days)
  const medMin = sessions.reduce((s, x) => s + x.minutes, 0)
  if (!rows.length && !sessions.length) return <Empty icon="chart" title={tr("Nothing to compare yet")} text={tr("Tick a habit, log your mood or finish a task and your steadiness shows up here.")} />
  return (
    <>
      {rows.length > 0 && <Segmented options={Object.keys(RANGES)} value={range} onChange={setRange} />}
      <div className="card list-card cs-list">
        {rows.map(r => {
          const s = summarize(r, days), strip = weekStrip(r), on = open === r.id, [arrow, why] = ARROW[s.trend] || []
          return (
            <div key={r.id} className="cs-row">
              <button type="button" className="cs-main" aria-expanded={on} onClick={() => setOpen(on ? null : r.id)}>
                <span className="cs-name">{r.name}</span>
                <span className="cs-strip" aria-hidden="true">{strip.map((v, i) => <i key={i} className={v == null ? '' : 'on'} style={shade(v)} />)}</span>
                <span className="cs-pct"><b className={s.fresh ? 'cs-new' : undefined}>{s.fresh ? tr("New") : s.pct == null ? '–' : `${Math.round(s.pct)}%`}</b>{arrow && <em className={`cs-${s.trend}`} role="img" aria-label={why}>{arrow}</em>}</span>
              </button>
              {on && <div className="cs-heat"><YearGrid cells={heatCells(r, weekStart)} weekStart={weekStart} size={18} label={tr("{r_name}, last 13 weeks", { r_name: r.name })} /></div>}
            </div>
          )
        })}
        {sessions.length > 0 && <>
          <div className="cs-row"><div className="cs-main cs-total"><span className="cs-name">{tr("Meditation minutes")}</span><b>{fmtMin(medMin)}</b></div></div>
          <div className="cs-row"><div className="cs-main cs-total"><span className="cs-name">{tr("Sessions")}</span><b>{sessions.length}</b></div></div>
        </>}
      </div>
      {rows.length > 0 && <p className="muted small">{tr("Squares are the last 12 weeks, darker is steadier. Tap a row for 13 weeks. Rest days and paused habits are left out.")}</p>}
    </>
  )
}

export default function Consistency() { return <><Year /><Rows /></> }

/** opened from a habit's detail, with that habit's heatmap already showing */
export function ConsistencySheet({ habitId, onClose }) {
  return <Sheet title={tr("Consistency")} onClose={onClose} tall><Rows focusId={habitId} /></Sheet>
}
