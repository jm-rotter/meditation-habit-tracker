import { useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { TIME_CATS, TIME_CAT_NAMES, autoBlocks, clock, dayStartMs, fmtSpan, hhmm, segmentsForDay, toMs, totalsOf, weekTotals } from './timelog.js'
import { Chips, Empty, Sheet } from './ui.jsx'
import Icon from './Icon.jsx'

const DAY = 86400000
const useNow = (ms = 20000) => {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

function BlockSheet({ block, dateKey, onClose }) {
  const { addBlock, updateBlock, removeBlock, time } = useData()
  const now = Date.now()
  const lastEnd = useMemo(() => {
    const ends = time.filter(b => b.end && b.end <= now && b.end >= dayStartMs(dateKey)).map(b => b.end)
    return ends.length ? Math.max(...ends) : dayStartMs(dateKey) + 9 * 3600000
  }, [time, dateKey, now])
  const [cat, setCat] = useState(block?.cat || 'Work / Study')
  const [start, setStart] = useState(hhmm(block?.start ?? lastEnd))
  const [end, setEnd] = useState(block ? (block.end ? hhmm(block.end) : '') : hhmm(Math.min(now, dayStartMs(dateKey) + DAY - 60000)))
  const [note, setNote] = useState(block?.note || '')
  const running = block && block.end == null

  const save = e => {
    e.preventDefault()
    const s = toMs(dateKey, start)
    let en = end ? toMs(dateKey, end) : null
    if (en != null && en <= s) en += DAY // past midnight
    const data = { cat, start: s, end: running && !end ? null : en, note: note.trim() }
    block ? updateBlock(block.id, data) : addBlock(data)
    onClose()
  }
  return (
    <Sheet title={block ? 'Edit activity' : 'Add activity'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="chips wrap">
          {TIME_CAT_NAMES.map(c => <button type="button" key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{TIME_CATS[c].icon} {c}</button>)}
        </div>
        <div className="two-col">
          <label className="field">From<input type="time" value={start} onChange={e => setStart(e.target.value)} required /></label>
          <label className="field">To{running && ' (running)'}<input type="time" value={end} onChange={e => setEnd(e.target.value)} required={!running} /></label>
        </div>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional)" maxLength={80} />
        <div className="btn-row">
          {block && <button type="button" className="danger" onClick={() => { removeBlock(block.id); onClose() }}><Icon name="trash" size={18} /> Delete</button>}
          <button className="primary grow" type="submit">Save</button>
        </div>
      </form>
    </Sheet>
  )
}

function Timeline({ segs, phoneDay, dateKey }) {
  const ds = dayStartMs(dateKey)
  const pct = ms => `${((ms - ds) / DAY) * 100}%`
  const hMax = phoneDay?.hourly ? Math.max(1, ...phoneDay.hourly) : 1
  return (
    <div className="timeline">
      <div className="track-label">You</div>
      <div className="track">{segs.map(s => <i key={s.id} style={{ left: pct(s.s), width: `${((s.e - s.s) / DAY) * 100}%`, background: TIME_CATS[s.cat]?.color }} title={`${s.cat} ${clock(s.s)}–${clock(s.e)}`} />)}</div>
      {phoneDay?.available && <>
        <div className="track-label">Phone</div>
        <div className="track phone-track">{phoneDay.hourly.map((v, h) => <i key={h} style={{ left: `${(h / 24) * 100}%`, width: `${100 / 24}%`, opacity: v ? 0.2 + 0.8 * (v / hMax) : 0 }} />)}</div>
      </>}
      <div className="axis-row muted small"><span /><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>
    </div>
  )
}

export default function DayLog() {
  const { time, sessions, phone, startActivity, stopActivity } = useData()
  const [date, setDate] = useState(dayKey())
  const [sheet, setSheet] = useState(null)
  const [view, setView] = useState('Day')
  const now = useNow()
  const isToday = date === dayKey(new Date(now))

  const all = useMemo(() => [...time, ...autoBlocks(sessions)], [time, sessions])
  const segs = useMemo(() => segmentsForDay(all, date, now), [all, date, now])
  const totals = totalsOf(segs)
  const tracked = Object.values(totals).reduce((a, b) => a + b, 0)
  const running = time.find(b => b.end == null)
  const phoneDay = phone.days[date]
  const week = useMemo(() => weekTotals(all, now), [all, now])
  const label = isToday ? 'Today' : parseKey(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })

  return (
    <div>
      <Chips options={['Day', 'Week']} value={view} onChange={setView} />

      {view === 'Day' && <>
        <div className="date-nav">
          <button className="icon-btn" onClick={() => setDate(dayKey(addDays(parseKey(date), -1)))} aria-label="Previous day"><Icon name="chevron" className="flip" /></button>
          <b>{label}</b>
          <button className="icon-btn" disabled={isToday} onClick={() => setDate(dayKey(addDays(parseKey(date), 1)))} aria-label="Next day"><Icon name="chevron" /></button>
        </div>

        {isToday && (
          <div className="card now-card">
            {running ? <>
              <div className="now-top"><span className="now-icon" style={{ background: TIME_CATS[running.cat].color }}>{TIME_CATS[running.cat].icon}</span>
                <div className="grow"><div className="muted small">Right now</div><b>{running.cat}</b><div className="muted small">since {clock(running.start)}</div></div>
                <div className="now-time">{fmtSpan(now - running.start)}</div></div>
              <div className="btn-row"><button className="ghost grow" onClick={() => setSheet(running)}>Edit</button><button className="primary grow" onClick={stopActivity}>Stop</button></div>
            </> : <p className="muted">Nothing running. Tap what you’re doing:</p>}
            <div className="cat-grid">
              {TIME_CAT_NAMES.filter(c => c !== 'Meditate').map(c => (
                <button key={c} className={`cat-btn ${running?.cat === c ? 'on' : ''}`} style={{ '--c': TIME_CATS[c].color }} onClick={() => startActivity(c)}><span>{TIME_CATS[c].icon}</span><small>{c}</small></button>
              ))}
            </div>
            {running && <p className="muted small">Tapping another activity switches over automatically.</p>}
          </div>
        )}

        <h2 className="section">Timeline</h2>
        <div className="card"><Timeline segs={segs} phoneDay={phoneDay} dateKey={date} /></div>

        {segs.length === 0 && <Empty emoji="🕰️" title="Nothing logged" text={isToday ? 'Start an activity above, or add something you already did.' : 'Add what you did on this day.'} />}

        {segs.length > 0 && <>
          <h2 className="section">Where the day went</h2>
          <div className="card">
            <div className="stack">{Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([c, ms]) => <i key={c} style={{ width: `${(ms / tracked) * 100}%`, background: TIME_CATS[c]?.color }} />)}</div>
            <div className="cat-list">
              {Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([c, ms]) => (
                <div key={c} className="cat-row"><i style={{ background: TIME_CATS[c]?.color }} /><span className="grow">{TIME_CATS[c]?.icon} {c}</span><span className="muted">{fmtSpan(ms)}</span><b>{Math.round((ms / tracked) * 100)}%</b></div>
              ))}
            </div>
            <p className="muted small">Tracked {fmtSpan(tracked)}{!isToday || true ? ` · untracked ${fmtSpan(Math.max(0, (isToday ? now - dayStartMs(date) : DAY) - tracked))}` : ''}{phoneDay?.available ? ` · phone ${fmtSpan(phoneDay.totalMs)}` : ''}</p>
          </div>

          <h2 className="section">Log</h2>
          <div className="card list-card">
            {segs.map(s => (
              <button key={s.id} className="row-item log-row" disabled={s.auto} onClick={() => !s.auto && setSheet(time.find(b => b.id === s.id))}>
                <span className="log-dot" style={{ background: TIME_CATS[s.cat]?.color }}>{TIME_CATS[s.cat]?.icon}</span>
                <div className="grow"><b>{s.cat}</b>{s.note && <span className="muted"> · {s.note}</span>}<div className="muted small">{clock(s.s)} – {s.end == null ? 'now' : clock(s.e)}{s.auto ? ' · from your sessions' : ''}</div></div>
                <span className="muted">{fmtSpan(s.e - s.s)}</span>
              </button>
            ))}
          </div>
        </>}
        <button className="fab" onClick={() => setSheet({ isNew: true })} aria-label="Add activity"><Icon name="plus" size={28} stroke={2.4} /></button>
      </>}

      {view === 'Week' && <WeekView week={week} />}
      {sheet && <BlockSheet block={sheet.isNew ? null : sheet} dateKey={date} onClose={() => setSheet(null)} />}
    </div>
  )
}

function WeekView({ week }) {
  const max = Math.max(3600000, ...week.map(d => Object.values(d.totals).reduce((a, b) => a + b, 0)))
  const days = week.filter(d => Object.keys(d.totals).length)
  const agg = {}
  days.forEach(d => Object.entries(d.totals).forEach(([c, ms]) => { agg[c] = (agg[c] || 0) + ms }))
  if (!days.length) return <Empty emoji="📅" title="No week yet" text="Log a few days and your weekly pattern shows up here." />
  return (
    <div>
      <h2 className="section">Last 7 days</h2>
      <div className="card">
        <div className="bars week-bars">
          {week.map(d => {
            const tot = Object.values(d.totals).reduce((a, b) => a + b, 0)
            return (
              <div key={d.key} className="bar-col"><span className="bar-val">{tot ? Math.round(tot / 360000) / 10 : ''}</span>
                <div className="bar-track stackcol" style={{ height: '100%' }}>
                  <div style={{ height: `${(tot / max) * 100}%`, display: 'flex', flexDirection: 'column-reverse', width: '100%' }}>
                    {Object.entries(d.totals).map(([c, ms]) => <i key={c} style={{ height: `${(ms / tot) * 100}%`, background: TIME_CATS[c]?.color, borderRadius: 0 }} />)}
                  </div></div>
                <small>{parseKey(d.key).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small></div>
            )
          })}
        </div>
        <p className="muted small">Hours tracked per day</p>
      </div>
      <h2 className="section">Average per logged day</h2>
      <div className="card"><div className="cat-list">
        {Object.entries(agg).sort((a, b) => b[1] - a[1]).map(([c, ms]) => (
          <div key={c} className="cat-row"><i style={{ background: TIME_CATS[c]?.color }} /><span className="grow">{TIME_CATS[c]?.icon} {c}</span><b>{fmtSpan(ms / days.length)}</b></div>
        ))}</div></div>
    </div>
  )
}
