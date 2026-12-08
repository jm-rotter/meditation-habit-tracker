import { useState } from 'react'
import { useData } from './data.jsx'
import Phone from './Phone.jsx'
import { Empty, Segmented } from './ui.jsx'
import Review from './Weekly.jsx'
import MoodPatterns from './MoodPatterns.jsx'
import SleepTrends from './SleepTrends.jsx'
import Consistency, { useConsistencyRows } from './Consistency.jsx'
import { tr } from './i18n.js'

/** Trends: steadiness (with meditation totals), sleep and mood patterns; one next step when there's nothing yet */
function Trends({ go }) {
  const { rows } = useConsistencyRows()
  const { sessions } = useData()
  if (!rows.length && !sessions.length) return <div className="card"><Empty icon="chart" title={tr("Nothing to show yet")} text={tr("Trends fill in as you tick habits, check in and sleep. Start with one small habit.")}
    action={go && <button type="button" className="primary" onClick={() => go('habits')}>{tr("Add a habit")}</button>} /></div>
  return <><Consistency /><SleepTrends /><MoodPatterns onGo={go} /></>
}

const SUBS = { Review: 'Your week or month, and how it compares.', Trends: 'How steady you are, and what shapes your days.', Phone: 'Where your phone time really goes.' }
/** initial: 'Week' | 'Month' open Review on that range; 'Review' | 'Trends' | 'Phone' open that view */
export default function Insights({ initial = 'Week', openBlocker, go }) {
  const [view, setView] = useState(SUBS[initial] ? initial : 'Review')
  return (
    <section>
      <header className="page-head"><h1 className="serif">{tr("Insights")}</h1><p className="muted">{SUBS[view]}</p></header>
      <Segmented options={Object.keys(SUBS)} value={view} onChange={setView} />
      {view === 'Review' && <Review initial={initial === 'Month' ? 'Month' : 'Week'} go={go} />}
      {view === 'Trends' && <Trends go={go} />}
      {view === 'Phone' && <Phone openBlocker={openBlocker} />}
    </section>
  )
}
