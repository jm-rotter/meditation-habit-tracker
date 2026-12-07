import { useEffect, useMemo, useRef, useState } from 'react'
import { HABIT_COLORS, HABIT_ICONS } from './content.js'
import { useData } from './data.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { AUTO_TYPES } from './habitAuto.js'
import { canRest as canRestDay, pausedLabel } from './habitRest.js'
import { ConsistencySheet } from './Consistency.jsx'
import { Chips, Segmented, Sheet, Toggle } from './ui.jsx'
import { useUX } from './ux.jsx'
import Journal from './Journal.jsx'
import Icon from './Icon.jsx'
import HabitGrid from './HabitGrid.jsx'
import { PARTS, PART_LABEL, partOf } from './habitGroups.js'
import { NAME_MAX, habitFrom, habitParse } from './habitParse.js'
import { clock } from './command.js'
import { WEEKDAYS, habitStats, isDue, isScheduled, isSkipped, scheduleLabel, scheduleOf, weekStartOf } from './habitStats.js'
import { ensureReminderPermission } from './habitReminders.js'
import { REST_CAP, restsIn30 } from './habitReminderPlan.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { COUNT_MAX, GOAL_MAX, GOAL_MIN, UNIT_MAX, countOn, goalOf } from './habitAmount.js'
import { isNative, phone as nativePhone, stepSensor } from './native.js'
import StepsField from './StepsField.jsx' // feature: q-steps-auto
import { autoApps } from './habitAutoApps.js'
import { autoLabel } from './habitInfer.js'
import IdeaCard from './InferCard.jsx'
const APPY = k => k === 'app' || k === 'limit'

/** the sheet's fields from a habit: a stored one (edit) or one read from the typed line (new) */
const draftOf = h => {
  const s = scheduleOf(h), g = goalOf(h)
  return { name: h.name || '', icon: h.icon || '🌿', color: h.color || HABIT_COLORS[0], part: h.part || null, type: s.type, days: s.days || [1, 3, 5], count: s.count || 3,
    amt: !!g, goalN: g?.n || h.goal?.n || 8, unit: g?.unit || h.goal?.unit || '', remind: h.remind || '', auto: h.auto || '', autoApp: h.autoApp || '',
    autoMin: h.autoMin || 20, autoHours: h.autoHours || 7, autoTime: h.autoTime || (h.auto === 'off' ? '22:00' : '07:00'), autoSteps: h.autoSteps || 6000 }
}
// which hand-set fields hide a chip: once you set it yourself, the words no longer decide it
const scheduleIn = f => (f.type === 'days' ? { type: 'days', days: f.days } : f.type === 'weekly' ? { type: 'weekly', count: f.count } : { type: 'daily' })
const CHIP_KEYS = { schedule: ['type', 'days', 'count'], goal: ['amt', 'goalN', 'unit'], time: ['remind'], part: ['part'], auto: ['auto'] }

export function HabitSheet({ habit, onClose }) {
  const { addHabit, updateHabit, removeHabit, restoreHabit, habits, settings, phone } = useData()
  const { toast } = useUX()
  const [text, setText] = useState('')
  const [skip, setSkip] = useState([])
  const [o, setO] = useState({}) // fields set by hand; the rest follow the habit (edit) or the words (new)
  const [more, setMore] = useState(!!habit)
  const input = useRef(null)
  const parsed = useMemo(() => (habit ? null : habitParse(text, { skip })), [habit, text, skip])
  const base = useMemo(() => draftOf(habit || habitFrom(parsed, habits)), [habit, parsed, habits])
  const f = { ...base, ...o }
  const set = (k, v) => setO(x => ({ ...x, [k]: typeof v === 'function' ? v(f[k]) : v }))
  const [access, setAccess] = useState(true)
  const appList = useMemo(() => autoApps(phone), [phone])
  useEffect(() => { if (isNative && APPY(f.auto)) nativePhone.hasAccess().then(setAccess, () => {}) }, [f.auto])
  const ws = weekStartOf(settings)
  const order = Array.from({ length: 7 }, (_, i) => (i + ws) % 7)
  const toggleDay = d => set('days', l => (l.includes(d) ? (l.length > 1 ? l.filter(x => x !== d) : l) : [...l, d].sort()))
  const name = f.name.trim(), ok = !!name && !(APPY(f.auto) && !f.autoApp)
  const save = async e => {
    e.preventDefault()
    if (!ok) return
    const { auto, remind } = f, schedule = scheduleIn(f)
    const goal = f.amt && !auto ? { n: f.goalN, unit: f.unit.trim() || 'times' } : null // counts are kept either way
    const data = { name: name.slice(0, NAME_MAX), icon: f.icon, color: f.color, auto: auto || null, autoApp: APPY(auto) ? f.autoApp || null : null, autoMin: APPY(auto) ? f.autoMin : null, autoHours: auto === 'sleep' ? f.autoHours : null, autoTime: auto === 'wake' || auto === 'off' ? f.autoTime : null, autoSteps: auto === 'steps' ? f.autoSteps : null, schedule, remind: remind || null, part: f.part, goal }
    if (habit) updateHabit(habit.id, data)
    else addHabit(data)
    onClose()
    if (isNative && remind && remind !== habit?.remind && !(await ensureReminderPermission())) toast('Notifications are off. Allow them in system settings to get reminders.', { icon: '🔕', ms: 4500 })
  }
  const off = k => { setSkip(l => [...l, k]); input.current?.focus() }
  const chips = []
  if (parsed) {
    const p = parsed, shown = k => !CHIP_KEYS[k].some(x => x in o)
    if (p.schedule.type !== 'daily' && shown('schedule')) chips.push(['schedule', 'repeat', scheduleLabel(p)])
    if (p.goal && shown('goal')) chips.push(['goal', 'target', `${p.goal.n} ${p.goal.unit} a day`])
    if (p.remind && shown('time')) chips.push(['time', 'clock', clock(p.remind)])
    if (p.part && (!p.remind || p.part !== partOf({ remind: p.remind })) && shown('part')) chips.push(['part', 'sun', PART_LABEL[p.part]])
    if (p.auto && shown('auto')) chips.push(['auto', 'sparkle', `Auto: ${p.auto === 'sleep' ? `sleep ${p.autoHours}h` : AUTO_TYPES[p.auto].label.toLowerCase()}`])
  }
  const icons = HABIT_ICONS.includes(f.icon) ? HABIT_ICONS : [f.icon, ...HABIT_ICONS]
  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <div className="hs-line">
          <span className="hs-icon" aria-hidden="true">{f.icon}</span>
          {habit ? <input value={f.name} onChange={e => set('name', e.target.value)} placeholder="Name" maxLength={NAME_MAX} aria-label="Habit name" />
            : <input ref={input} autoFocus value={text} onChange={e => { setText(e.target.value); if (!e.target.value) setSkip([]) }} placeholder="e.g. Read 20 pages every evening" maxLength={120} aria-label="New habit" enterKeyHint="done" autoComplete="off" />}
        </div>
        {parsed && name && <div className="qa-preview" aria-live="polite">
          {chips.map(([k, ic, label]) => <button type="button" key={k} className="qa-chip" onClick={() => off(k)} aria-label={`${label}. Tap to remove`} title="Tap to remove"><Icon name={ic} size={13} />{label}<Icon name="x" size={11} stroke={2.4} /></button>)}
          {parsed.name.length > NAME_MAX && <span className="muted small">Saved as “{name}”</span>}
          {!chips.length && <span className="muted small">{scheduleLabel({ schedule: scheduleIn(f) })} · {PART_LABEL[partOf(f)]}</span>}
        </div>}
        <button type="button" className="hg-fold" aria-expanded={more} onClick={() => setMore(m => !m)}><span className="grow">More options</span><Icon name="chevron" size={16} stroke={2.2} /></button>
        {more && <>
          <h3 className="label">Icon</h3>
          <div className="swatches">{icons.map(i => <button type="button" key={i} className={`sw ${f.icon === i ? 'on' : ''}`} aria-pressed={f.icon === i} onClick={() => set('icon', i)}>{i}</button>)}</div>
          <h3 className="label">Colour</h3>
          <div className="swatches">{HABIT_COLORS.map(c => <button type="button" key={c} aria-label={c} aria-pressed={f.color === c} className={`sw dot ${f.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('color', c)} />)}</div>
          <h3 className="label">Time of day</h3>
          <Segmented options={PARTS} value={f.part || partOf(habit ? { ...habit, ...f, part: null } : f)} onChange={v => set('part', v)} render={p => PART_LABEL[p]} />
          <h3 className="label">Schedule</h3>
          <Segmented options={['daily', 'days', 'weekly']} value={f.type} onChange={v => set('type', v)} render={t => ({ daily: 'Every day', days: 'Days', weekly: 'Times a week' })[t]} />
          {f.type === 'days' && <div className="weekday-pick" style={{ '--c': f.color }}>
            {order.map(d => <button type="button" key={d} className={f.days.includes(d) ? 'on' : ''} aria-pressed={f.days.includes(d)} aria-label={WEEKDAYS[d]} onClick={() => toggleDay(d)}>{WEEKDAYS[d].slice(0, 2)}</button>)}
          </div>}
          {f.type === 'weekly' && <div className="stepper">
            <button type="button" className="icon-btn" disabled={f.count <= 1} onClick={() => set('count', c => c - 1)} aria-label="Fewer times">−</button>
            <b>{f.count}×</b><span className="muted">a week</span>
            <button type="button" className="icon-btn" disabled={f.count >= 6} onClick={() => set('count', c => c + 1)} aria-label="More times"><Icon name="plus" size={18} stroke={2.4} /></button>
          </div>}
          {!f.auto && <>
            <h3 className="label">Daily amount</h3>
            <div className="remind-row">
              <span className="grow">Count an amount<span className="muted small block">{f.amt ? 'Tap once per step. Done when you reach the goal.' : 'e.g. 8 glasses of water, 20 pages'}</span></span>
              <Toggle on={f.amt} onChange={v => set('amt', v)} label="Count an amount" />
            </div>
            {f.amt && <div className="amt-goal">
              <span className="muted small">Goal per day</span>
              <div className="stepper">
                <button type="button" className="icon-btn" disabled={f.goalN <= GOAL_MIN} onClick={() => set('goalN', n => Math.max(GOAL_MIN, n - 1))} aria-label="Smaller goal">−</button>
                <b aria-live="polite">{f.goalN}</b>
                <button type="button" className="icon-btn" disabled={f.goalN >= GOAL_MAX} onClick={() => set('goalN', n => Math.min(GOAL_MAX, n + 1))} aria-label="Bigger goal"><Icon name="plus" size={18} stroke={2.4} /></button>
              </div>
              <input className="amt-unit" value={f.unit} onChange={e => set('unit', e.target.value)} maxLength={UNIT_MAX} placeholder="times" aria-label="Unit" />
            </div>}
          </>}
          {isNative && <>
            <h3 className="label">Reminder</h3>
            <div className="remind-row">
              <span className="grow">{f.remind ? 'Remind me at' : 'No reminder'}</span>
              {f.remind && <input type="time" value={f.remind} onChange={e => set('remind', e.target.value)} aria-label="Reminder time" />}
              <Toggle on={!!f.remind} onChange={v => set('remind', v ? habit?.remind || '20:00' : '')} label="Reminder" />
            </div>
            {f.remind && <p className="muted small">{f.type === 'days' ? 'On your chosen days' : 'Every day'}, with a Done button right in the notification.</p>}
          </>}
          <h3 className="label">Tracking</h3>
          <Chips options={['', ...Object.keys(AUTO_TYPES).filter(k => (k === 'steps' ? stepSensor || f.auto === 'steps' : isNative || !APPY(k)))]} value={f.auto} onChange={k => { set('auto', k); if (k === 'off' && !habit?.autoTime) set('autoTime', '22:00') }} render={k => (k ? AUTO_TYPES[k].label : 'Manual')} />
          <p className="muted small">{f.auto ? AUTO_TYPES[f.auto].hint + '. You can still tick it by hand.' : 'You tick it off yourself.'}</p>
          {APPY(f.auto) && <div className="auto-cfg">
            {!access && <div className="auto-need"><span className="grow">Needs phone usage access</span><button type="button" className="ghost small-btn" onClick={() => nativePhone.openSettings()}>Grant access</button></div>}
            {appList.length ? <select value={f.autoApp} onChange={e => set('autoApp', e.target.value)} aria-label="App">
              <option value="">Choose an app</option>
              {appList.map(a => <option key={a.pkg} value={a.pkg}>{a.label}</option>)}
            </select> : <p className="muted small">{access ? 'No apps seen yet. Open the Insights tab once to load them.' : 'Apps appear here after you grant access.'}</p>}
            <div className="auto-step"><span className="muted small">{f.auto === 'limit' ? 'At most, minutes a day' : 'Minutes a day'}</span><div className="stepper">
              <button type="button" className="icon-btn" disabled={f.autoMin <= 5} onClick={() => set('autoMin', m => Math.max(5, m - 5))} aria-label="Fewer minutes">−</button>
              <b aria-live="polite">{f.autoMin}</b>
              <button type="button" className="icon-btn" disabled={f.autoMin >= 240} onClick={() => set('autoMin', m => Math.min(240, m + 5))} aria-label="More minutes"><Icon name="plus" size={18} stroke={2.4} /></button>
            </div></div>
          </div>}
          {f.auto === 'sleep' && <div className="auto-cfg"><div className="auto-step"><span className="muted small">Hours of sleep</span><div className="stepper">
            <button type="button" className="icon-btn" disabled={f.autoHours <= 4} onClick={() => set('autoHours', h => Math.max(4, h - 0.5))} aria-label="Fewer hours">−</button>
            <b aria-live="polite">{f.autoHours}</b>
            <button type="button" className="icon-btn" disabled={f.autoHours >= 12} onClick={() => set('autoHours', h => Math.min(12, h + 0.5))} aria-label="More hours"><Icon name="plus" size={18} stroke={2.4} /></button>
          </div></div></div>}
          {f.auto === 'steps' && <StepsField value={f.autoSteps} onChange={v => set('autoSteps', v)} />}
          {(f.auto === 'wake' || f.auto === 'off') && <div className="auto-cfg"><div className="auto-step"><span className="muted small">{f.auto === 'off' ? 'Phone down from' : 'Up by'}</span>
            <input type="time" value={f.autoTime} onChange={e => set('autoTime', e.target.value)} aria-label={f.auto === 'off' ? 'Phone down from time' : 'Up by time'} /></div></div>}
        </>}
        <div className="btn-row">
          {habit && <button type="button" className="danger" onClick={() => { const at = habits.findIndex(x => x.id === habit.id); removeHabit(habit.id); onClose(); toast(`Deleted ${habit.name}`, { action: { label: 'Undo', onClick: () => restoreHabit(habit, at) } }) }}><Icon name="trash" size={18} /> Delete</button>}
          <button className="primary grow" type="submit" disabled={!ok}>{habit ? 'Save' : 'Add habit'}</button>
        </div>
      </form>
    </Sheet>
  )
}

const shortDate = k => parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const dayState = (h, k, done) => (done(k) ? 'done' : isSkipped(h, k) ? 'rest day' : 'not done')
const restCls = (h, k, done) => (isSkipped(h, k) && !done(k) ? 'skip' : '')
/** amount habits: a day with some steps but short of the goal */
const partCls = (h, k, done) => (!done(k) && h.counts?.[k] > 0 && goalOf(h) ? 'part' : '')
const amtState = (h, k, done) => { const g = goalOf(h); return g && !done(k) && h.counts?.[k] > 0 ? `${h.counts[k]} of ${g.n} ${g.unit}` : dayState(h, k, done) }

/** GitHub-style year: 53 week columns × 7 weekday rows, scrolled to today */
function Heatmap({ h, done, onToggle, weekStart }) {
  const ref = useRef(null)
  const today = dayKey(), t = parseKey(today)
  const start = addDays(t, -((t.getDay() - weekStart + 7) % 7) - 52 * 7)
  const cols = Array.from({ length: 53 }, (_, c) => Array.from({ length: 7 }, (_, r) => dayKey(addDays(start, c * 7 + r))))
  const order = cols[0].map(k => parseKey(k).getDay())
  const year = cols.flat().filter(k => k <= today && done(k)).length
  useEffect(() => { const el = ref.current; if (el) el.scrollLeft = el.scrollWidth }, [])
  return (
    <div className="heatmap" style={{ '--c': h.color }}>
      <div className="hm-wrap">
        <div className="hm-days" aria-hidden="true"><span />{order.map(d => <span key={d}>{[1, 3, 5].includes(d) ? WEEKDAYS[d] : ''}</span>)}</div>
        <div className="hm-scroll" ref={ref}>
          <div className="hm-grid">
            {cols.map(col => {
              const first = col.find(k => k.endsWith('-01'))
              return [
                <span key={col[0] + 'm'} className="hm-month">{first ? parseKey(first).toLocaleDateString(undefined, { month: 'short' }) : ''}</span>,
                ...col.map(k => (k > today
                  ? <span key={k} className="hm-cell future" />
                  : <button key={k} className={`hm-cell ${done(k) ? 'on' : ''} ${partCls(h, k, done)} ${restCls(h, k, done)} ${isScheduled(h, k) ? '' : 'off'} ${k === today ? 'today' : ''}`}
                    onClick={() => onToggle(k)} aria-label={`${shortDate(k)}: ${amtState(h, k, done)}`} />)),
              ]
            })}
          </div>
        </div>
      </div>
      <p className="muted small hm-foot"><span>{year} completion{year === 1 ? '' : 's'} in the last year</span><span>{goalOf(h) ? 'Tap a day: done or clear' : 'Tap a day to change it'}</span></p>
    </div>
  )
}

function HabitDetail({ habit: h, onClose, onEdit }) {
  const { habitDone, settings, updateHabit, phone } = useData()
  const { toast } = useUX()
  const toggle = useHabitToggle(), step = useHabitStep()
  const [steady, setSteady] = useState(false)
  const weekStart = weekStartOf(settings)
  const done = k => habitDone(h, k)
  const g = goalOf(h), x = g && countOn(h, dayKey())
  const st = habitStats(h, done, { weekStart })
  const max = Math.max(1, ...st.byWeekday)
  const order = Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7)
  const today = dayKey(), resting = isSkipped(h, today), rests = restsIn30(h, done)
  const capped = !resting && rests >= REST_CAP
  // only offer a rest when it changes something: today is due (scheduled, weekly target not yet met) or already rested
  const paused = pausedLabel(h, today), canRest = canRestDay(h, today, { done: done(today), due: isDue(h, today, done, { weekStart }) })
  const rest = () => {
    const prev = h.skip || {}, { [today]: _, ...cleared } = prev
    updateHabit(h.id, { skip: resting ? cleared : { ...prev, [today]: true } })
    toast(resting ? 'Rest day removed' : 'Rest day. Your streak is safe.', { icon: resting ? undefined : '🌙', action: { label: 'Undo', onClick: () => updateHabit(h.id, { skip: prev }) } })
  }
  const resume = () => {
    const prev = { pausedFrom: h.pausedFrom ?? null, pausedUntil: h.pausedUntil ?? null }
    updateHabit(h.id, { pausedFrom: null, pausedUntil: null })
    toast(`${h.name} resumed`, { action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
  }
  return (
    <Sheet title="Habit details" onClose={onClose}>
      <div className="hd-head" style={{ '--c': h.color }}>
        <span className="hd-icon">{h.icon}</span>
        <div className="grow"><h2 className="serif">{h.name}</h2>
          <p className="muted small">{scheduleLabel(h)}{g ? ` · ${g.n} ${g.unit} a day` : ''}{isNative && h.remind ? ` · ⏰ ${h.remind}` : ''}{h.auto ? ` · auto: ${autoLabel(h, phone.apps)}` : ''}{paused ? ` · ${paused}` : ''}</p></div>
      </div>
      {g && <div className="amt-today card" style={{ '--c': h.color }}>
        <span className="grow"><b>Today</b><span className="muted small block">{x >= g.n ? 'Goal reached ✓' : `${g.n - x} to go`}</span></span>
        <div className="stepper">
          <button type="button" className="icon-btn" disabled={x <= 0} onClick={() => step(h, -1)} aria-label={`One less ${g.unit}`}>−</button>
          <b aria-live="polite"><span className="amt-big">{x}/{g.n}</span> <small className="muted">{g.unit}</small></b>
          <button type="button" className="icon-btn" disabled={x >= COUNT_MAX} onClick={() => step(h, 1)} aria-label={`One more ${g.unit}`}><Icon name="plus" size={18} stroke={2.4} /></button>
        </div>
        <div className="amt-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (x / g.n) * 100)}%` }} /></div>
      </div>}
      <Heatmap h={h} done={done} onToggle={k => toggle(h, k)} weekStart={weekStart} />
      <div className="hd-stats" style={{ '--c': h.color }}>
        <div className="card stat-tile"><b><Icon name="flame" size={18} fill /> {st.streak}</b><span>{st.unit} streak</span></div>
        <div className="card stat-tile"><b>{st.best}</b><span>best {st.unit} streak</span></div>
        <div className="card stat-tile"><b>{st.total}</b><span>total check-ins</span></div>
        <div className="card stat-tile"><b>{st.rate}%</b><span>last 30 days</span></div>
        <div className="card stat-tile wide">
          <div><b>{st.bestWeekday == null ? '–' : WEEKDAYS[st.bestWeekday]}</b><span>best weekday</span></div>
          <div className="hd-bars" aria-hidden="true">{order.map(d => <i key={d} className={d === st.bestWeekday ? 'top' : ''}><em style={{ height: `${(st.byWeekday[d] / max) * 100}%` }} /><small>{WEEKDAYS[d][0]}</small></i>)}</div>
        </div>
      </div>
      <div className="btn-row">
        <button type="button" className="ghost hd-edit grow" onClick={onEdit}><Icon name="edit" size={18} /> Edit habit</button>
        <button type="button" className="ghost hd-edit grow" onClick={() => setSteady(true)}><Icon name="chart" size={18} /> Consistency</button>
        {paused ? <button type="button" className="ghost hd-edit grow" onClick={resume} aria-label={`${paused}. Resume`}>Resume</button>
          : canRest && <button type="button" className="ghost hd-edit grow" onClick={rest} disabled={capped} aria-pressed={resting}>{resting ? 'Undo rest' : '🌙 Rest today'}</button>}
      </div>
      {canRest && capped && !paused && <p className="muted small" style={{ marginTop: 10 }}>{REST_CAP} rest days used in the last 30 days. Rest days are for the odd off day.</p>}
      {steady && <ConsistencySheet habitId={h.id} onClose={() => setSteady(false)} />}
    </Sheet>
  )
}

function HabitBoard() {
  const { habits } = useData()
  const [sheet, setSheet] = useState(null)
  const [open, setOpen] = useState(null)
  const detail = habits.find(h => h.id === open)
  return (
    <div className="habit-board">
      <HabitGrid onOpen={setOpen} onAdd={() => setSheet({})} />
      <IdeaCard onEdit={setSheet} />
      <button className="fab" onClick={() => setSheet({})} aria-label="Add habit"><Icon name="plus" size={28} stroke={2.4} /></button>
      {detail && <HabitDetail habit={detail} onClose={() => setOpen(null)} onEdit={() => { setOpen(null); setSheet(detail) }} />}
      {sheet && <HabitSheet habit={sheet.id ? sheet : null} onClose={() => setSheet(null)} />}
    </div>
  )
}

export default function Habits({ initial = 'Habits' }) {
  const [view, setView] = useState(initial === 'Journal' ? 'Journal' : 'Habits')
  return (
    <section>
      <header className="page-head"><h1 className="serif">{view}</h1><p className="muted">{({ Habits: 'Small things, done consistently.', Journal: 'Reflect, a few lines at a time.' })[view]}</p></header>
      <Segmented options={['Habits', 'Journal']} value={view} onChange={setView} />
      {view === 'Habits' && <HabitBoard />}
      {view === 'Journal' && <Journal />}
    </section>
  )
}
