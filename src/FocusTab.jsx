import { useState } from 'react'
import Tasks from './Tasks.jsx'
import Focus from './Focus.jsx'
import FocusLog from './FocusLog.jsx'
import { Segmented } from './ui.jsx'

const SUB = { Focus: 'Deep work in calm, timed rounds.', Tasks: 'Decide what matters, then do that first.', Log: 'Every round you focused, fixable.' }

export default function FocusTab({ startFocus, initial = 'Focus' }) {
  const [view, setView] = useState(['Tasks', 'Log'].includes(initial) ? initial : 'Focus')
  return (
    <section>
      <header className="page-head"><h1 className="serif">Focus</h1><p className="muted">{SUB[view]}</p></header>
      <Segmented options={['Focus', 'Tasks', 'Log']} value={view} onChange={setView} />
      {view === 'Focus' && <Focus startFocus={startFocus} onTasks={() => setView('Tasks')} />}
      {view === 'Log' && <FocusLog />}
      {view === 'Tasks' && <Tasks startFocus={startFocus} />}
    </section>
  )
}
