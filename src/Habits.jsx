import { useState } from 'react'
import { useStored, dayKey } from './storage.js'

function streak(done) {
  const d = new Date()
  if (!done[dayKey(d)]) d.setDate(d.getDate() - 1) // today not yet done doesn't break streak
  let n = 0
  while (done[dayKey(d)]) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export default function Habits() {
  const [habits, setHabits] = useStored('habits', [])
  const [name, setName] = useState('')
  const today = dayKey()

  const add = e => {
    e.preventDefault()
    if (!name.trim()) return
    setHabits(h => [...h, { id: Date.now(), name: name.trim(), done: {} }])
    setName('')
  }
  const toggle = id => setHabits(hs => hs.map(h => h.id !== id ? h : { ...h, done: { ...h.done, [today]: !h.done[today] } }))
  const remove = id => setHabits(hs => hs.filter(h => h.id !== id))

  return (
    <section>
      <h1>Habits</h1>
      <form onSubmit={add} className="add">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="New habit, e.g. Morning stretch" />
        <button className="primary" type="submit">Add</button>
      </form>
      <ul className="habits">
        {habits.map(h => (
          <li key={h.id}>
            <button className={`check ${h.done[today] ? 'on' : ''}`} onClick={() => toggle(h.id)} aria-label={`Toggle ${h.name}`}>{h.done[today] ? '✓' : ''}</button>
            <span className="name">{h.name}</span>
            <span className="streak">{streak(h.done)}d 🔥</span>
            <button className="del" onClick={() => remove(h.id)} aria-label={`Delete ${h.name}`}>×</button>
          </li>
        ))}
      </ul>
      {habits.length === 0 && <p className="muted">Add your first habit to start a streak.</p>}
    </section>
  )
}
