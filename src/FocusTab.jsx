import { useState } from 'react'
import Tasks from './Tasks.jsx'
import Focus from './Focus.jsx'
import { Segmented } from './ui.jsx'
import { tr } from './i18n.js'

const SUB = { Focus: 'Deep work in calm, timed rounds.', Tasks: 'Decide what matters, then do that first.' }

export default function FocusTab({ startFocus, initial = 'Focus' }) {
  const [view, setView] = useState(initial === 'Tasks' ? 'Tasks' : 'Focus')
  return (
    <section>
      <header className="page-head"><h1 className="serif">{tr("Focus")}</h1><p className="muted">{SUB[view]}</p></header>
      <Segmented options={['Focus', 'Tasks']} value={view} onChange={setView} />
      {view === 'Focus' && <Focus startFocus={startFocus} onTasks={() => setView('Tasks')} />}
      {view === 'Tasks' && <Tasks startFocus={startFocus} />}
    </section>
  )
}
