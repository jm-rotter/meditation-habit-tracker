import { useEffect, useMemo, useRef, useState } from 'react'
import { HABIT_COLORS, HABIT_ICONS } from './content.js'
import { useData } from './data.jsx'
import { addDays, dayKey, lastDays, parseKey } from './store.js'
import { analyze } from './phone.js'
import { AUTO_TYPES } from './habitAuto.js'
import { canRest as canRestDay, pausedLabel } from './habitRest.js'
import { learnModel, suggestHabits, topInterests } from './suggest.js'
import { weekTotals, autoBlocks } from './timelog.js'
import { ConsistencySheet } from './Consistency.jsx'
import { Chips, Empty, Segmented, Sheet, Toggle } from './ui.jsx'
import { useUX } from './ux.jsx'
import Journal from './Journal.jsx'
import Icon from './Icon.jsx'
import AIIdeas from './AIIdeas.jsx'
import HabitSlipCard from './HabitSlipCard.jsx'
import { WEEKDAYS, habitStats, isDue, isPaused, isScheduled, isSkipped, scheduleLabel, scheduleOf, weekProgress, weekStartOf } from './habitStats.js'
import { ensureReminderPermission } from './habitReminders.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { COUNT_MAX, GOAL_MAX, GOAL_MIN, UNIT_MAX, countOn, goalOf } from './habitAmount.js'
import { isNative, phone as nativePhone } from './native.js'
import { autoApps } from './habitAutoApps.js'
import { autoLabel } from './habitInfer.js'
import InferCard from './InferCard.jsx'
const APPY = k => k === 'app' || k === 'limit'

function HabitSheet({ habit, onClose }) {
  const { addHabit, updateHabit, removeHabit, settings, phone } = useData()
  const { confirm, toast } = useUX()
  const [name, setName] = useState(habit?.name || '')
  const [icon, setIcon] = useState(habit?.icon || '🌿')
  const [color, setColor] = useState(habit?.color || HABIT_COLORS[0])
  const [auto, setAuto] = useState(habit?.auto || '')
  const [autoApp, setAutoApp] = useState(habit?.autoApp || '')
  const [autoMin, setAutoMin] = useState(habit?.autoMin || 20)
  const [autoHours, setAutoHours] = useState(habit?.autoHours || 7)
  const [autoTime, setAutoTime] = useState(habit?.autoTime || '07:00')
  const [access, setAccess] = useState(true)
  const appList = useMemo(() => autoApps(phone), [phone])
  useEffect(() => { if (isNative && APPY(auto)) nativePhone.hasAccess().then(setAccess, () => {}) }, [auto])
  const s0 = scheduleOf(habit)
  const [type, setType] = useState(s0.type)
  const [days, setDays] = useState(s0.days || [1, 3, 5])
  const [count, setCount] = useState(s0.count || 3)
  const [remind, setRemind] = useState(habit?.remind || '')
  const g0 = goalOf(habit)
  const [amt, setAmt] = useState(!!g0)
  const [goalN, setGoalN] = useState(g0?.n || habit?.goal?.n || 8)
  const [unit, setUnit] = useState(g0?.unit || habit?.goal?.unit || '')
  const ws = weekStartOf(settings)
  const order = Array.from({ length: 7 }, (_, i) => (i + ws) % 7)
  const toggleDay = d => setDays(l => (l.includes(d) ? (l.length > 1 ? l.filter(x => x !== d) : l) : [...l, d].sort()))
  const save = async e => {
    e.preventDefault()
    if (!name.trim() || (APPY(auto) && !autoApp)) return
    const schedule = type === 'days' ? { type, days } : type === 'weekly' ? { type, count } : { type: 'daily' }
    const goal = amt && !auto ? { n: goalN, unit: unit.trim() || 'times' } : null // counts are kept either way
    const data = { name: name.trim(), icon, color, auto: auto || null, autoApp: APPY(auto) ? autoApp || null : null, autoMin: APPY(auto) ? autoMin : null, autoHours: auto === 'sleep' ? autoHours : null, autoTime: auto === 'wake' || auto === 'off' ? autoTime : null, schedule, remind: remind || null, ...(goal || habit?.goal ? { goal } : {}) }
    habit ? updateHabit(habit.id, data) : addHabit(data)
    onClose()
    if (remind && remind !== habit?.remind && !(await ensureReminderPermission())) toast('Notifications are off. Allow them in system settings to get reminders.', { icon: '🔕', ms: 4500 })
  }
  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <input autoFocus={!habit} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Evening stretch" maxLength={40} />
        <h3 className="label">Icon</h3>
        <div className="swatches">{HABIT_ICONS.map(i => <button type="button" key={i} className={`sw ${icon === i ? 'on' : ''}`} onClick={() => setIcon(i)}>{i}</button>)}</div>
        <h3 className="label">Colour</h3>
        <div className="swatches">{HABIT_COLORS.map(c => <button type="button" key={c} aria-label={c} className={`sw dot ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
        <h3 className="label">Schedule</h3>
        <Segmented options={['daily', 'days', 'weekly']} value={type} onChange={setType} render={t => ({ daily: 'Every day', days: 'Days', weekly: 'Times a week' })[t]} />
        {type === 'days' && <div className="weekday-pick" style={{ '--c': color }}>
          {order.map(d => <button type="button" key={d} className={days.includes(d) ? 'on' : ''} aria-pressed={days.includes(d)} aria-label={WEEKDAYS[d]} onClick={() => toggleDay(d)}>{WEEKDAYS[d].slice(0, 2)}</button>)}
        </div>}
        {type === 'weekly' && <div className="stepper">
          <button type="button" className="icon-btn" disabled={count <= 1} onClick={() => setCount(c => c - 1)} aria-label="Fewer times">−</button>
          <b>{count}×</b><span className="muted">a week</span>
          <button type="button" className="icon-btn" disabled={count >= 6} onClick={() => setCount(c => c + 1)} aria-label="More times"><Icon name="plus" size={18} stroke={2.4} /></button>
        </div>}
        {!auto && <>
          <h3 className="label">Daily amount</h3>
          <div className="remind-row">
            <span className="grow">Count an amount<span className="muted small block">{amt ? 'Tap once per step. Done when you reach the goal.' : 'e.g. 8 glasses of water, 20 pages'}</span></span>
            <Toggle on={amt} onChange={setAmt} label="Count an amount" />
          </div>
          {amt && <div className="amt-goal">
            <span className="muted small">Goal per day</span>
            <div className="stepper">
              <button type="button" className="icon-btn" disabled={goalN <= GOAL_MIN} onClick={() => setGoalN(n => Math.max(GOAL_MIN, n - 1))} aria-label="Smaller goal">−</button>
              <b aria-live="polite">{goalN}</b>
              <button type="button" className="icon-btn" disabled={goalN >= GOAL_MAX} onClick={() => setGoalN(n => Math.min(GOAL_MAX, n + 1))} aria-label="Bigger goal"><Icon name="plus" size={18} stroke={2.4} /></button>
            </div>
            <input className="amt-unit" value={unit} onChange={e => setUnit(e.target.value)} maxLength={UNIT_MAX} placeholder="times" aria-label="Unit" />
          </div>}
        </>}
        {isNative && <>
          <h3 className="label">Reminder</h3>
          <div className="remind-row">
            <span className="grow">{remind ? 'Remind me at' : 'No reminder'}</span>
            {remind && <input type="time" value={remind} onChange={e => setRemind(e.target.value)} aria-label="Reminder time" />}
            <Toggle on={!!remind} onChange={on => setRemind(on ? habit?.remind || '20:00' : '')} label="Reminder" />
          </div>
          {remind && <p className="muted small">{type === 'days' ? 'On your chosen days' : 'Every day'}, with a Done button right in the notification.</p>}
        </>}
        <h3 className="label">Tracking</h3>
        <Chips options={['', ...Object.keys(AUTO_TYPES).filter(k => isNative || !APPY(k))]} value={auto} onChange={k => { setAuto(k); if (k === 'off' && !habit?.autoTime) setAutoTime('22:00') }} render={k => (k ? AUTO_TYPES[k].label : 'Manual')} />
        <p className="muted small">{auto ? AUTO_TYPES[auto].hint + '. You can still tick it by hand.' : 'You tick it off yourself.'}</p>
        {APPY(auto) && <div className="auto-cfg">
          {!access && <div className="auto-need"><span className="grow">Needs phone usage access</span><button type="button" className="ghost small-btn" onClick={() => nativePhone.openSettings()}>Grant access</button></div>}
          {appList.length ? <select value={autoApp} onChange={e => setAutoApp(e.target.value)} aria-label="App">
            <option value="">Choose an app</option>
            {appList.map(a => <option key={a.pkg} value={a.pkg}>{a.label}</option>)}
          </select> : <p className="muted small">{access ? 'No apps seen yet. Open the Insights tab once to load them.' : 'Apps appear here after you grant access.'}</p>}
          <div className="auto-step"><span className="muted small">{auto === 'limit' ? 'At most, minutes a day' : 'Minutes a day'}</span><div className="stepper">
            <button type="button" className="icon-btn" disabled={autoMin <= 5} onClick={() => setAutoMin(m => Math.max(5, m - 5))} aria-label="Fewer minutes">−</button>
            <b aria-live="polite">{autoMin}</b>
            <button type="button" className="icon-btn" disabled={autoMin >= 240} onClick={() => setAutoMin(m => Math.min(240, m + 5))} aria-label="More minutes"><Icon name="plus" size={18} stroke={2.4} /></button>
          </div></div>
        </div>}
        {auto === 'sleep' && <div className="auto-cfg"><div className="auto-step"><span className="muted small">Hours of sleep</span><div className="stepper">
          <button type="button" className="icon-btn" disabled={autoHours <= 4} onClick={() => setAutoHours(h => Math.max(4, h - 0.5))} aria-label="Fewer hours">−</button>
          <b aria-live="polite">{autoHours}</b>
          <button type="button" className="icon-btn" disabled={autoHours >= 12} onClick={() => setAutoHours(h => Math.min(12, h + 0.5))} aria-label="More hours"><Icon name="plus" size={18} stroke={2.4} /></button>
        </div></div></div>}
        {(auto === 'wake' || auto === 'off') && <div className="auto-cfg"><div className="auto-step"><span className="muted small">{auto === 'off' ? 'Phone down from' : 'Up by'}</span>
          <input type="time" value={autoTime} onChange={e => setAutoTime(e.target.value)} aria-label={auto === 'off' ? 'Phone down from time' : 'Up by time'} /></div></div>}
        <div className="btn-row">
          {habit && <button type="button" className="danger" onClick={async () => { if (await confirm({ title: `Delete “${habit.name}”?`, body: 'Its history will be removed too.', danger: true, ok: 'Delete' })) { removeHabit(habit.id); onClose() } }}><Icon name="trash" size={18} /> Delete</button>}
          <button className="primary grow" type="submit">{habit ? 'Save' : 'Add habit'}</button>
        </div>
      </form>
    </Sheet>
  )
}

const PAGE = 6
function Suggestions() {
  const d = useData()
  const { habits, addHabit, updateSettings, suggestFeedback, restoreSuggestions, habitDone } = d
  const { toast } = useUX()
  const [round, setRound] = useState(0)
  const [page, setPage] = useState(0)
  const A = useMemo(() => analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: d.settings.screenGoal }), [d.phone, d.minutesByDay, d.moods, d.settings.screenGoal])
  const ideas = useMemo(() => suggestHabits({ habits, habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal,
    timeWeek: weekTotals([...d.time, ...autoBlocks(d.sessions)]), settings: d.settings, learn: d.suggest, seed: `${dayKey()}:${round}` }),
  [habits, A, d.sessions, d.moods, d.moodTags, d.tasks, d.focus, d.journal, d.time, d.settings, d.suggest, round]) // eslint-disable-line react-hooks/exhaustive-deps
  const tuned = useMemo(() => topInterests(learnModel({ habits, habitDone, learn: d.suggest })), [habits, d.suggest]) // eslint-disable-line react-hooks/exhaustive-deps
  const hiddenCount = Object.keys(d.suggest?.hidden || {}).length
  const pages = Math.max(1, Math.ceil(ideas.length / PAGE))
  const shown = ideas.slice((page % pages) * PAGE, (page % pages) * PAGE + PAGE)
  if (!ideas.length && !hiddenCount) return null
  const add = s => {
    const h = addHabit({ name: s.name, icon: s.icon, color: s.color, auto: s.auto || null, suggestKey: s.key })
    suggestFeedback('add', s.key, h.id)
    if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
  }
  const dismiss = s => { suggestFeedback('dismiss', s.key); toast('Got it. You won’t see that one again.', { icon: '👋' }) }
  const more = () => { if (page + 1 >= pages) { setPage(0); setRound(r => r + 1) } else setPage(p => p + 1) }
  return (
    <div className="suggest">
      <div className="section-row"><h2 className="section"><Icon name="sparkle" size={18} /> Suggested for you</h2>
        {shown.length > 1 && <button className="link" onClick={() => shown.slice(0, 3).forEach(add)}>Add top 3</button>}</div>
      {tuned.length > 0 && <p className="muted small suggest-tuned">Tuned to you on this device: {tuned.join(' · ')}</p>}
      {shown.length > 0 && <div className="hscroll">
        {shown.map(s => (
          <div key={s.key} className="card idea" style={{ '--c': s.color }}>
            <div className="idea-top"><span className="habit-icon">{s.icon}</span>
              <span className="idea-tags">{s.auto && <span className="tag auto">auto-tracked</span>}
                <button className="icon-btn idea-x" onClick={() => dismiss(s)} aria-label={`Don’t suggest ${s.name}`}><Icon name="x" size={16} /></button></span></div>
            <b>{s.name}</b><p className="muted small">{s.why}</p>
            <button className="ghost" onClick={() => add(s)}><Icon name="plus" size={16} stroke={2.4} /> Add</button>
          </div>
        ))}
      </div>}
      <div className="suggest-foot">
        {ideas.length > 0 && <button className="link" onClick={more}>↻ More ideas</button>}
        {hiddenCount > 0 && <button className="link muted" onClick={() => { restoreSuggestions(); toast(`Restored ${hiddenCount} hidden suggestion${hiddenCount > 1 ? 's' : ''}`) }}>{hiddenCount} hidden · restore</button>}
      </div>
    </div>
  )
}

const shortDate = k => parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
/** rest days: a soft cap per habit, UI only (habitStats.js stays pure) */
const REST_CAP = 4
const restsIn30 = (h, done) => lastDays(30).filter(k => isSkipped(h, k) && !isPaused(h, k) && !done(k) && isScheduled(h, k)).length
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
  return (
    <Sheet title="Habit details" onClose={onClose}>
      <div className="hd-head" style={{ '--c': h.color }}>
        <span className="hd-icon">{h.icon}</span>
        <div className="grow"><h2 className="serif">{h.name}</h2>
          <p className="muted small">{scheduleLabel(h)}{g ? ` · ${g.n} ${g.unit} a day` : ''}{isNative && h.remind ? ` · ⏰ ${h.remind}` : ''}{h.auto ? ` · auto: ${autoLabel(h, phone.apps)}` : ''}</p></div>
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
        {canRest && <button type="button" className="ghost hd-edit grow" onClick={rest} disabled={capped || !!paused} aria-pressed={resting}>{paused || (resting ? 'Undo rest' : '🌙 Rest today')}</button>}
      </div>
      {canRest && capped && !paused && <p className="muted small" style={{ marginTop: 10 }}>{REST_CAP} rest days used in the last 30 days. Rest days are for the odd off day.</p>}
      {steady && <ConsistencySheet habitId={h.id} onClose={() => setSteady(false)} />}
    </Sheet>
  )
}

function HabitList() {
  const { habits, habitDone, settings, phone } = useData()
  const toggle = useHabitToggle(), step = useHabitStep()
  const [sheet, setSheet] = useState(null)
  const [open, setOpen] = useState(null)
  const week = lastDays(7)
  const today = dayKey()
  const weekStart = weekStartOf(settings)
  const detail = habits.find(h => h.id === open)

  return (
    <div>
      <InferCard />
      <HabitSlipCard onEdit={setSheet} />
      <AIIdeas />
      <Suggestions />
      {habits.length === 0 && <Empty emoji="🌱" title="Plant your first habit" text="Pick a suggestion above or add your own. Consistency beats intensity." />}
      <div className="habit-list">
        {habits.map(h => {
          const done = k => habitDone(h, k)
          const s = scheduleOf(h), st = habitStats(h, done, { weekStart })
          const wp = s.type === 'weekly' && weekProgress(h, done, { weekStart })
          const units = `${st.unit}${st.streak === 1 ? '' : 's'}`, rests = restsIn30(h, done)
          const g = goalOf(h), x = g && countOn(h, today)
          return (
            <div key={h.id} className="card habit" style={{ '--c': h.color }}>
              <div className="habit-top">
                <button className="habit-main" onClick={() => setOpen(h.id)} aria-label={`Open ${h.name}`}>
                  <span className="habit-icon">{h.icon}</span>
                  <span className="grow"><span className="habit-name">{h.name} {h.auto && <span className="tag auto" title={`Ticks itself: ${autoLabel(h, phone.apps)}`}>auto · {autoLabel(h, phone.apps)}</span>}</span>
                    <span className="muted small"><Icon name="flame" size={13} fill /> {st.streak} {units} · {g ? `${x}/${g.n} ${g.unit} today · ${wp ? `${wp.done}/${wp.count} this week` : `${st.rate}% (30d)`}` : wp ? `${wp.count}/week · ${wp.done} this week` : `${s.type === 'days' ? scheduleLabel(h) : `best ${st.best}`} · ${st.rate}% (30d)`}{rests ? ` · ${rests} rest` : ''}</span></span>
                </button>
                {g
                  ? <button className={`check lg amt ${done(today) ? 'on' : ''}`} style={{ '--p': Math.min(1, x / g.n) }} disabled={x >= COUNT_MAX} onClick={() => step(h)} aria-label={`Add one to ${h.name}, ${x} of ${g.n} ${g.unit}`}>{done(today) ? <Icon name="check" size={20} stroke={3} /> : <span className="amt-x">{x}<small>/{g.n}</small></span>}</button>
                  : <button className={`check lg ${done(today) ? 'on' : ''}`} onClick={() => toggle(h, today)} aria-label={`Toggle ${h.name} today`}>{done(today) && <Icon name="check" size={20} stroke={3} />}</button>}
              </div>
              <div className="week">
                {week.map(k => (
                  <button key={k} className={`day ${done(k) ? 'on' : ''} ${partCls(h, k, done)} ${restCls(h, k, done)} ${k === today ? 'today' : ''} ${isScheduled(h, k) ? '' : 'off'}`} onClick={() => toggle(h, k)} aria-label={`${shortDate(k)}: ${amtState(h, k, done)}`}>
                    <small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</small><i />
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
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
      <header className="page-head"><h1 className="serif">Habits</h1><p className="muted">{({ Habits: 'Small things, done consistently.', Journal: 'Reflect, a few lines at a time.' })[view]}</p></header>
      <Segmented options={['Habits', 'Journal']} value={view} onChange={setView} />
      {view === 'Habits' && <HabitList />}
      {view === 'Journal' && <Journal />}
    </section>
  )
}
