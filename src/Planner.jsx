import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { TIME_CATS, TIME_CAT_NAMES, autoBlocks, clock, dayStartMs, fmtSpan, hhmm, segmentsForDay, toMs } from './timelog.js'
import { Sheet, Toggle } from './ui.jsx'
import { haptic, useUX } from './ux.jsx'
import Icon from './Icon.jsx'

const PX_PER_MIN = 1.2
const FIRST_HOUR = 6
const DAY = 86400000

function PlanSheet({ plan, preset, dateKey, onClose, onFocus }) {
  const { addPlan, updatePlan, removePlan, tasks } = useData()
  const [title, setTitle] = useState(plan?.title || preset?.title || '')
  const [cat, setCat] = useState(plan?.cat || preset?.cat || 'Work / Study')
  const [start, setStart] = useState(hhmm(plan?.start ?? preset?.start ?? Date.now()))
  const [end, setEnd] = useState(hhmm(plan?.end ?? preset?.end ?? Date.now() + 3600000))
  const [taskId, setTaskId] = useState(plan?.taskId || preset?.taskId || '')
  const [done, setDone] = useState(!!plan?.done)
  const save = e => {
    e.preventDefault()
    if (!title.trim()) return
    const s = toMs(dateKey, start); let en = toMs(dateKey, end); if (en <= s) en += DAY
    const data = { date: dateKey, title: title.trim(), cat, start: s, end: en, taskId: taskId || null, done }
    plan ? updatePlan(plan.id, data) : addPlan(data)
    onClose()
  }
  return (
    <Sheet title={plan ? 'Edit block' : 'Plan a block'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <input autoFocus={!plan} value={title} onChange={e => setTitle(e.target.value)} placeholder="What will you do?" maxLength={80} />
        <div className="two-col">
          <label className="field">Start<input type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
          <label className="field">End<input type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
        </div>
        <div className="chips wrap">{TIME_CAT_NAMES.map(c => <button type="button" key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{TIME_CATS[c].icon} {c}</button>)}</div>
        <label className="field">Linked task
          <select value={taskId} onChange={e => { setTaskId(e.target.value); const t = tasks.find(x => x.id === e.target.value); if (t && !title) setTitle(t.title) }}>
            <option value="">None</option>
            {tasks.filter(t => !t.done || t.id === taskId).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select></label>
        {plan && <div className="row-between"><strong>Done</strong><Toggle on={done} onChange={setDone} label="Done" /></div>}
        <div className="btn-row">
          {plan && <button type="button" className="danger" onClick={() => { removePlan(plan.id); onClose() }}><Icon name="trash" size={18} /></button>}
          {plan && <button type="button" className="ghost grow" onClick={() => { onClose(); onFocus(plan) }}><Icon name="play" size={16} fill stroke={0} /> Focus</button>}
          <button className="primary grow" type="submit">Save</button>
        </div>
      </form>
    </Sheet>
  )
}

export default function Planner({ startFocus }) {
  const { plans, time, sessions, tasks, updatePlan, addPlan } = useData()
  const { toast } = useUX()
  const [date, setDate] = useState(dayKey())
  const [sheet, setSheet] = useState(null)
  const [now, setNow] = useState(Date.now())
  const scroller = useRef(null)
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(id) }, [])
  const isToday = date === dayKey()
  const ds = dayStartMs(date)
  const dayPlans = plans.filter(p => p.date === date).sort((a, b) => a.start - b.start)
  const actual = useMemo(() => segmentsForDay([...time, ...autoBlocks(sessions)], date, now), [time, sessions, date, now])
  const top = ms => ((ms - ds) / 60000 - FIRST_HOUR * 60) * PX_PER_MIN
  const hours = Array.from({ length: 24 - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i)

  useEffect(() => {
    if (!scroller.current) return
    const target = isToday ? Math.max(0, top(now) - 120) : top(ds + 8 * 3600000)
    scroller.current.scrollTop = target
  }, [date]) // eslint-disable-line react-hooks/exhaustive-deps

  const unscheduled = tasks.filter(t => !t.done && t.important && !plans.some(p => p.taskId === t.id && !p.done)).sort((a, b) => (quadrantOf(a) === 'do' ? -1 : 1) - (quadrantOf(b) === 'do' ? -1 : 1)).slice(0, 6)
  const nextFree = (len = 45) => {
    let s = Math.max(isToday ? Math.ceil(now / 900000) * 900000 : ds + 9 * 3600000, ds + FIRST_HOUR * 3600000)
    for (const p of dayPlans) if (p.end > s && p.start < s + len * 60000) s = Math.ceil(p.end / 900000) * 900000
    return [s, s + len * 60000]
  }
  const schedule = t => { const [s, e] = nextFree(); addPlan({ date, title: t.title, taskId: t.id, cat: 'Work / Study', start: s, end: e, done: false }); haptic(); toast(`Scheduled ${clock(s)}`, { icon: '🗓️' }) }

  const planned = dayPlans.reduce((s, p) => s + (p.end - p.start), 0)
  const doneCount = dayPlans.filter(p => p.done).length
  const tracked = actual.reduce((s, a) => s + (a.e - a.s), 0)
  const focusPlan = p => startFocus({ focus: Math.min(90, Math.max(10, Math.round((p.end - p.start) / 60000))), brk: 5, taskId: p.taskId, label: p.title, sound: 'mix:deep', block: true, planId: p.id })

  return (
    <div>
      <div className="date-nav">
        <button className="icon-btn" onClick={() => setDate(dayKey(addDays(parseKey(date), -1)))} aria-label="Previous day"><Icon name="chevron" className="flip" /></button>
        <div className="center"><b>{isToday ? 'Today' : parseKey(date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</b>
          <div className="muted small">{dayPlans.length ? `${fmtSpan(planned)} planned · ${doneCount}/${dayPlans.length} done · ${fmtSpan(tracked)} tracked` : 'Nothing planned yet'}</div></div>
        <button className="icon-btn" onClick={() => setDate(dayKey(addDays(parseKey(date), 1)))} aria-label="Next day"><Icon name="chevron" /></button>
      </div>

      {unscheduled.length > 0 && (
        <div className="unsched">
          <span className="muted small">Important tasks to schedule: tap to add at the next free slot</span>
          <div className="chips">{unscheduled.map(t => <button key={t.id} className={`chip q-${quadrantOf(t)} sched-chip`} onClick={() => schedule(t)}>+ {t.title}</button>)}</div>
        </div>
      )}

      <div className="card planner" ref={scroller}>
        <div className="plan-grid" style={{ height: (24 - FIRST_HOUR) * 60 * PX_PER_MIN + 20 }}>
          {hours.map(h => (
            <button key={h} className="hour-row" style={{ top: (h - FIRST_HOUR) * 60 * PX_PER_MIN }} onClick={() => setSheet({ preset: { start: ds + h * 3600000, end: ds + (h + 1) * 3600000 } })} aria-label={`Plan at ${h}:00`}>
              <span>{h === 24 ? '' : new Date(ds + h * 3600000).toLocaleTimeString(undefined, { hour: 'numeric' })}</span>
            </button>
          ))}
          {/* actual time from the day log, as a thin strip for plan-vs-actual */}
          {actual.filter(a => a.e > ds + FIRST_HOUR * 3600000).map(a => <i key={a.id} className="actual" style={{ top: Math.max(0, top(a.s)), height: Math.max(2, (a.e - Math.max(a.s, ds + FIRST_HOUR * 3600000)) / 60000 * PX_PER_MIN), background: TIME_CATS[a.cat]?.color }} title={`Actual: ${a.cat}`} />)}
          {dayPlans.map(p => {
            const h = Math.max(26, (p.end - p.start) / 60000 * PX_PER_MIN - 3)
            const c = TIME_CATS[p.cat]?.color
            return (
              <div key={p.id} className={`plan-block ${p.done ? 'done' : ''} ${isToday && now >= p.start && now < p.end ? 'live' : ''}`} style={{ top: top(p.start), height: h, '--c': c }} onClick={() => setSheet(p)}>
                <button className={`check ${p.done ? 'on' : ''}`} style={{ '--c': c }} onClick={e => { e.stopPropagation(); updatePlan(p.id, { done: !p.done }); haptic() }} aria-label="Done">{p.done && <Icon name="check" size={12} stroke={3} />}</button>
                <div className="grow"><b>{p.title}</b>{h > 40 && <div className="small">{clock(p.start)} – {clock(p.end)}</div>}</div>
                {!p.done && h > 34 && <button className="mini-add" style={{ '--qc': c }} onClick={e => { e.stopPropagation(); focusPlan(p) }} aria-label="Start focus"><Icon name="play" size={12} fill stroke={0} /></button>}
              </div>
            )
          })}
          {isToday && now > ds + FIRST_HOUR * 3600000 && <div className="now-line" style={{ top: top(now) }}><span>{clock(now)}</span></div>}
        </div>
      </div>
      <p className="muted small center">Tap an hour to plan · colored strip = what you actually logged</p>
      <button className="fab" onClick={() => { const [s, e] = nextFree(60); setSheet({ preset: { start: s, end: e } }) }} aria-label="Plan a block"><Icon name="plus" size={28} stroke={2.4} /></button>
      {sheet && <PlanSheet plan={sheet.preset ? null : sheet} preset={sheet.preset} dateKey={date} onClose={() => setSheet(null)} onFocus={focusPlan} />}
    </div>
  )
}
