import { useState } from 'react'
import { useData } from './data.jsx'
import Phone from './Phone.jsx'
import { Empty, Segmented } from './ui.jsx'
import Weekly from './Weekly.jsx'
import MonthReview from './MonthReview.jsx'
import Awards from './Awards.jsx'
import MoodPatterns from './MoodPatterns.jsx'
import SleepTrends from './SleepTrends.jsx'
import Consistency, { useConsistencyRows } from './Consistency.jsx'

/** Trends: steadiness (with meditation totals), sleep and mood patterns; one next step when there's nothing yet */
function Trends({ go }) {
  const { rows } = useConsistencyRows()
  const { sessions } = useData()
  if (!rows.length && !sessions.length) return <div className="card"><Empty emoji="📈" title="Nothing to show yet" text="Trends fill in as you tick habits, check in and sleep. Start with one small habit."
    action={go && <button type="button" className="primary" onClick={() => go('habits')}>Add a habit</button>} /></div>
  return <><Consistency /><SleepTrends /><MoodPatterns onGo={go} /></>
}

const SUBS = { Week: 'Your week across everything.', Month: 'Your month, and how it compares.', Trends: 'How steady you are, and what shapes your days.', Phone: 'Where your phone time really goes.' }
export default function Insights({ initial = 'Week', openBlocker, go }) {
  const [view, setView] = useState(SUBS[initial] ? initial : 'Week')
  return (
    <section>
      <header className="page-head"><h1 className="serif">Insights</h1><p className="muted">{SUBS[view]}</p></header>
      <Segmented options={Object.keys(SUBS)} value={view} onChange={setView} />
      {view === 'Week' && <Weekly />}
      {view === 'Month' && <><MonthReview onGo={go} /><Awards /></>}
      {view === 'Trends' && <Trends go={go} />}
      {view === 'Phone' && <Phone openBlocker={openBlocker} />}
    </section>
  )
}
