import { useState } from 'react'
import Planner from './Planner.jsx'
import Tasks from './Tasks.jsx'
import Focus from './Focus.jsx'
import { Segmented } from './ui.jsx'

const SUB = { Today: 'Plan your day, then see how it really went.', Matrix: 'Decide what matters with the Eisenhower matrix.', Focus: 'Deep work in focused rounds.' }

export default function Plan({ startFocus, initial = 'Today' }) {
  const [view, setView] = useState(initial)
  return (
    <section>
      <header className="page-head"><h1 className="serif">Plan</h1><p className="muted">{SUB[view]}</p></header>
      <Segmented options={['Today', 'Matrix', 'Focus']} value={view} onChange={setView} />
      {view === 'Today' && <Planner startFocus={startFocus} />}
      {view === 'Matrix' && <Tasks />}
      {view === 'Focus' && <Focus startFocus={startFocus} />}
    </section>
  )
}
