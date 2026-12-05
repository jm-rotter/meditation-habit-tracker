import { useMemo, useState } from 'react'
import { HABIT_COLORS, HABIT_ICONS } from './content.js'
import { useData } from './data.jsx'
import { bestStreak, dayKey, lastDays, parseKey, streakOf } from './store.js'
import { analyze } from './phone.js'
import { AUTO_TYPES } from './habitAuto.js'
import { learnModel, suggestHabits, topInterests } from './suggest.js'
import { weekTotals, autoBlocks } from './timelog.js'
import { Chips, Empty, Segmented, Sheet } from './ui.jsx'
import { useUX } from './ux.jsx'
import DayLog from './DayLog.jsx'
import Journal from './Journal.jsx'
import Icon from './Icon.jsx'

function HabitSheet({ habit, onClose }) {
  const { addHabit, updateHabit, removeHabit } = useData()
  const { confirm } = useUX()
  const [name, setName] = useState(habit?.name || '')
  const [icon, setIcon] = useState(habit?.icon || '🌿')
  const [color, setColor] = useState(habit?.color || HABIT_COLORS[0])
  const [auto, setAuto] = useState(habit?.auto || '')
  const save = e => {
    e.preventDefault()
    if (!name.trim()) return
    const data = { name: name.trim(), icon, color, auto: auto || null }
    habit ? updateHabit(habit.id, data) : addHabit(data)
    onClose()
  }
  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <input autoFocus={!habit} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Evening stretch" maxLength={40} />
        <h3 className="label">Icon</h3>
        <div className="swatches">{HABIT_ICONS.map(i => <button type="button" key={i} className={`sw ${icon === i ? 'on' : ''}`} onClick={() => setIcon(i)}>{i}</button>)}</div>
        <h3 className="label">Colour</h3>
        <div className="swatches">{HABIT_COLORS.map(c => <button type="button" key={c} aria-label={c} className={`sw dot ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
        <h3 className="label">Tracking</h3>
        <Chips options={['', ...Object.keys(AUTO_TYPES)]} value={auto} onChange={setAuto} render={k => (k ? AUTO_TYPES[k].label : 'Manual')} />
        <p className="muted small">{auto ? AUTO_TYPES[auto].hint + '. You can still tick it by hand.' : 'You tick it off yourself.'}</p>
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

function HabitList() {
  const { habits, toggleHabit, habitDone } = useData()
  const [sheet, setSheet] = useState(null)
  const week = lastDays(7)
  const today = dayKey()
  const created = h => h.created || today
  const tap = (h, k) => { if (!habitDone(h, k)) toggleHabit(h.id, k); else if (!h.auto || h.done[k]) toggleHabit(h.id, k) }

  return (
    <div>
      <Suggestions />
      {habits.length === 0 && <Empty emoji="🌱" title="Plant your first habit" text="Pick a suggestion above or add your own. Consistency beats intensity." />}
      <div className="habit-list">
        {habits.map(h => {
          const done = k => habitDone(h, k)
          const streak = streakOf(done)
          const days30 = lastDays(30).filter(k => k >= created(h))
          const pct = days30.length ? Math.round((days30.filter(done).length / days30.length) * 100) : 0
          const keys = lastDays(60).filter(done)
          return (
            <div key={h.id} className="card habit" style={{ '--c': h.color }}>
              <div className="habit-top">
                <button className="habit-icon" onClick={() => setSheet(h)} aria-label={`Edit ${h.name}`}>{h.icon}</button>
                <div className="grow"><div className="habit-name">{h.name} {h.auto && <span className="tag auto">auto</span>}</div>
                  <div className="muted small"><Icon name="flame" size={13} fill /> {streak} day{streak === 1 ? '' : 's'} · best {bestStreak(keys)} · {pct}% (30d)</div></div>
                <button className={`check lg ${done(today) ? 'on' : ''}`} onClick={() => tap(h, today)} aria-label={`Toggle ${h.name} today`}>{done(today) && <Icon name="check" size={20} stroke={3} />}</button>
              </div>
              <div className="week">
                {week.map(k => (
                  <button key={k} className={`day ${done(k) ? 'on' : ''} ${k === today ? 'today' : ''}`} onClick={() => tap(h, k)} aria-label={`${k} ${done(k) ? 'done' : 'not done'}`}>
                    <small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</small><i />
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <button className="fab" onClick={() => setSheet({})} aria-label="Add habit"><Icon name="plus" size={28} stroke={2.4} /></button>
      {sheet && <HabitSheet habit={sheet.id ? sheet : null} onClose={() => setSheet(null)} />}
    </div>
  )
}

export default function Routine() {
  const [view, setView] = useState('Habits')
  return (
    <section>
      <header className="page-head"><h1 className="serif">Routine</h1><p className="muted">{({ Habits: 'Small things, done daily.', 'Day log': 'See how your time really goes.', Journal: 'Reflect, a few lines at a time.' })[view]}</p></header>
      <Segmented options={['Habits', 'Day log', 'Journal']} value={view} onChange={setView} />
      {view === 'Habits' && <HabitList />}
      {view === 'Day log' && <DayLog />}
      {view === 'Journal' && <Journal />}
    </section>
  )
}
