import { useMemo } from 'react'
import { useData } from './data.jsx'
import { MOODS } from './content.js'
import { weekStartOf } from './habitStats.js'
import { dayKey, parseKey } from './store.js'
import { fmtDiff, moodCalendar, moodPatterns } from './moodPatterns.js'

const DAYS = 60
const short = k => parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function FactorRow({ f }) {
  const higher = f.diff > 0
  return (
    <div className="row-item mp-row" role="listitem">
      <span className="big-emoji" aria-hidden="true">{f.icon}</span>
      <span className="grow mp-name">{f.label}</span>
      <span className="sr-only">: mood {Math.abs(f.diff).toFixed(1)} {higher ? 'higher' : 'lower'}, {f.nWith} days</span>
      <b className={`mp-diff ${higher ? 'up' : 'down'}`} aria-hidden="true">{fmtDiff(f.diff)}</b>
      <span className="muted small mp-n" aria-hidden="true">{f.nWith} {f.nWith === 1 ? 'day' : 'days'}</span>
    </div>
  )
}

function MoodCalendar({ cells, today }) {
  const heads = cells.slice(0, 7).map(c => parseKey(c.key).toLocaleDateString(undefined, { weekday: 'narrow' }))
  const month = k => parseKey(k).toLocaleDateString(undefined, { month: 'short' })
  const range = month(cells[0].key) === month(today) ? month(today) : `${month(cells[0].key)} – ${month(today)}`
  return (
    <div className="mp-cal-wrap">
      <div className="between muted small mp-cal-top"><span>Last 5 weeks</span><span>{range}</span></div>
      <div className="mp-cal mp-heads" aria-hidden="true">{heads.map((h, i) => <span key={i}>{h}</span>)}</div>
      <div className="mp-cal" role="list" aria-label="Mood calendar, last 5 weeks">
        {cells.map(c => {
          const d = parseKey(c.key).getDate()
          if (c.future) return <span key={c.key} className="mp-day future" aria-hidden="true">{d}</span>
          const label = `${short(c.key)}: ${c.mood ? MOODS[c.mood - 1][1] : 'no check-in'}`
          return <span key={c.key} role="listitem" title={label}
            className={`mp-day m${c.mood || 0}${c.key === today ? ' today' : ''}`}><span aria-hidden="true">{d}</span><span className="sr-only">{label}</span></span>
        })}
      </div>
      <div className="legend muted small mp-legend" aria-hidden="true">
        {MOODS[0][0]} <i className="mp-day m1" /><i className="mp-day m2" /><i className="mp-day m3" /><i className="mp-day m4" /><i className="mp-day m5" /> {MOODS[4][0]}
      </div>
    </div>
  )
}

/** Insights → Week: which tags, habits and practices go with better (and harder) mood days, plus a mood calendar */
export default function MoodPatterns({ onGo }) {
  const { moods, moodTags, habits, habitDone, minutesByDay, focusByDay, journal, settings } = useData()
  const today = dayKey()
  const ws = weekStartOf(settings)
  const p = useMemo(() => moodPatterns({ moods, moodTags, habits, habitDone, minutesByDay, focusByDay, journal, today, days: DAYS }),
    [moods, moodTags, habits, habitDone, minutesByDay, focusByDay, journal, today])
  const cells = useMemo(() => moodCalendar(moods, { today, weekStart: ws }), [moods, today, ws])
  const none = p.ready && !p.lifts.length && !p.drags.length

  return (
    <>
      <h2 className="section">Mood patterns</h2>
      <div className="card mp">
        {!p.ready ? (
          <div className="mp-empty">
            <p>Check in your mood on {p.need} more {p.need === 1 ? 'day' : 'days'} to see patterns</p>
            <p className="muted small">You’ll see which tags, habits and practices go with your better days.</p>
            {onGo && <button type="button" className="ghost mp-go" onClick={() => onGo('home')}>Check in on Today</button>}
          </div>
        ) : none ? (
          <p className="muted">No clear patterns in your last {p.days} check-ins yet. Adding tags on Today helps them show up.</p>
        ) : (
          <>
            <p className="muted small mp-intro">On days you… <span>(last {DAYS} days, {p.days} check-ins)</span></p>
            {p.lifts.length > 0 && <>
              <h3 className="mp-sub">Go with better days</h3>
              <div role="list" aria-label="Go with better days">{p.lifts.map(f => <FactorRow key={f.id} f={f} />)}</div>
            </>}
            {p.drags.length > 0 && <>
              <h3 className="mp-sub">Go with harder days</h3>
              <div role="list" aria-label="Go with harder days">{p.drags.map(f => <FactorRow key={f.id} f={f} />)}</div>
            </>}
            <p className="muted small mp-note">Patterns, not proof: numbers are average mood (1–5) compared with your other days.</p>
          </>
        )}
        <MoodCalendar cells={cells} today={today} />
      </div>
    </>
  )
}
