import { useState } from 'react'
import { HABIT_COLORS, HABIT_ICONS } from './content.js'
import { useData } from './data.jsx'
import { bestStreak, dayKey, lastDays, parseKey, streakOf } from './store.js'
import { Empty, Sheet } from './ui.jsx'
import Icon from './Icon.jsx'

const SUGGESTIONS = [['🙏', 'Meditate'], ['💧', 'Drink water'], ['📖', 'Read 10 pages'], ['🏃', 'Move your body'], ['✍️', 'Journal'], ['😴', 'Sleep by 11pm']]

function HabitSheet({ habit, onClose }) {
  const { addHabit, updateHabit, removeHabit } = useData()
  const [name, setName] = useState(habit?.name || '')
  const [icon, setIcon] = useState(habit?.icon || '🌿')
  const [color, setColor] = useState(habit?.color || HABIT_COLORS[0])
  const save = e => {
    e.preventDefault()
    if (!name.trim()) return
    habit ? updateHabit(habit.id, { name: name.trim(), icon, color }) : addHabit({ name: name.trim(), icon, color })
    onClose()
  }
  return (
    <Sheet title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <input autoFocus={!habit} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Evening stretch" maxLength={40} />
        {!habit && <div className="chips wrap">{SUGGESTIONS.map(([i, n]) => <button type="button" key={n} className="chip" onClick={() => { setName(n); setIcon(i) }}>{i} {n}</button>)}</div>}
        <h3 className="label">Icon</h3>
        <div className="swatches">{HABIT_ICONS.map(i => <button type="button" key={i} className={`sw ${icon === i ? 'on' : ''}`} onClick={() => setIcon(i)}>{i}</button>)}</div>
        <h3 className="label">Colour</h3>
        <div className="swatches">{HABIT_COLORS.map(c => <button type="button" key={c} aria-label={c} className={`sw dot ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
        <div className="btn-row">
          {habit && <button type="button" className="danger" onClick={() => { if (confirm(`Delete “${habit.name}” and its history?`)) { removeHabit(habit.id); onClose() } }}><Icon name="trash" size={18} /> Delete</button>}
          <button className="primary grow" type="submit">{habit ? 'Save' : 'Add habit'}</button>
        </div>
      </form>
    </Sheet>
  )
}

export default function Habits() {
  const { habits, toggleHabit } = useData()
  const [sheet, setSheet] = useState(null)
  const week = lastDays(7)
  const today = dayKey()
  const created = h => h.created || today

  return (
    <section>
      <header className="page-head"><h1 className="serif">Habits</h1><p className="muted">Small things, done daily.</p></header>
      {habits.length === 0 && <Empty emoji="🌱" title="Plant your first habit" text="Pick something tiny you can do every day. Consistency beats intensity." />}
      <div className="habit-list">
        {habits.map(h => {
          const keys = Object.keys(h.done)
          const streak = streakOf(k => h.done[k])
          const days30 = lastDays(30).filter(k => k >= created(h))
          const pct = days30.length ? Math.round((days30.filter(k => h.done[k]).length / days30.length) * 100) : 0
          return (
            <div key={h.id} className="card habit" style={{ '--c': h.color }}>
              <div className="habit-top">
                <button className="habit-icon" onClick={() => setSheet(h)} aria-label={`Edit ${h.name}`}>{h.icon}</button>
                <div className="grow"><div className="habit-name">{h.name}</div>
                  <div className="muted small"><Icon name="flame" size={13} fill /> {streak} day{streak === 1 ? '' : 's'} · best {bestStreak(keys)} · {pct}% (30d)</div></div>
                <button className={`check lg ${h.done[today] ? 'on' : ''}`} onClick={() => toggleHabit(h.id)} aria-label={`Toggle ${h.name} today`}>{h.done[today] && <Icon name="check" size={20} stroke={3} />}</button>
              </div>
              <div className="week">
                {week.map(k => (
                  <button key={k} className={`day ${h.done[k] ? 'on' : ''} ${k === today ? 'today' : ''}`} onClick={() => toggleHabit(h.id, k)} aria-label={`${k} ${h.done[k] ? 'done' : 'not done'}`}>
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
    </section>
  )
}
