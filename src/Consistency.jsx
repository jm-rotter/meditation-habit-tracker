import { useState } from 'react'
import { useData } from './data.jsx'
import { Empty, Segmented, Sheet } from './ui.jsx'
import { consistencyRows, sortRows, summarize, weekStrip, lastCells } from './consistency.js'
import { weekStartOf } from './habitStats.js'
import { dayKey, fmtMin, parseKey } from './store.js'

const RANGES = { '7 days': 7, '30 days': 30, '90 days': 90 }
const ARROW = { up: ['↑', 'up on the period before'], down: ['↓', 'down on the period before'], flat: ['→', 'steady against the period before'] }
const shade = v => ({ '--s': v == null ? 0 : Math.max(0.12, v) })

function Heat({ r, weekStart }) {
  // 13 columns of weeks, first weekday on top, ending with this week
  const cells = lastCells(r, 91)
  const lead = (parseKey(cells[0].k).getDay() - weekStart + 7) % 7
  const pad = Array.from({ length: lead }, (_, i) => ({ k: `p${i}`, d: 0, pad: true }))
  return (
    <div className="cs-heat" role="img" aria-label={`${r.name}, last 90 days`}>
      {[...pad, ...cells].map(c => <i key={c.k} className={c.pad ? 'pad' : c.d > 0 ? 'on' : ''} style={c.d > 0 ? shade(c.h / c.d) : undefined} title={c.pad ? undefined : c.k} />)}
    </div>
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
  if (!rows.length && !sessions.length) return <Empty emoji="📈" title="Nothing to compare yet" text="Tick a habit, log your mood or finish a task and your steadiness shows up here." />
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
                <span className="cs-pct"><b>{s.pct == null ? '–' : `${Math.round(s.pct)}%`}</b>{arrow && <em className={`cs-${s.trend}`} role="img" aria-label={why}>{arrow}</em>}</span>
              </button>
              {on && <Heat r={r} weekStart={weekStart} />}
            </div>
          )
        })}
        {sessions.length > 0 && <>
          <div className="cs-row"><div className="cs-main cs-total"><span className="cs-name">Meditation minutes</span><b>{fmtMin(medMin)}</b></div></div>
          <div className="cs-row"><div className="cs-main cs-total"><span className="cs-name">Sessions</span><b>{sessions.length}</b></div></div>
        </>}
      </div>
      {rows.length > 0 && <p className="muted small">Squares are the last 12 weeks, darker is steadier. Tap a row for 90 days. Rest days and paused habits are left out.</p>}
    </>
  )
}

export default function Consistency() { return <Rows /> }

/** opened from a habit's detail, with that habit's heatmap already showing */
export function ConsistencySheet({ habitId, onClose }) {
  return <Sheet title="Consistency" onClose={onClose} tall><Rows focusId={habitId} /></Sheet>
}
