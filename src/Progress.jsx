import { useState } from 'react'
import { useData } from './data.jsx'
import Phone from './Phone.jsx'
import { Segmented } from './ui.jsx'
import Weekly from './Weekly.jsx'
import MonthReview from './MonthReview.jsx'
import Awards from './Awards.jsx'
import TunedCard from './Tuned.jsx'
import MoodPatterns from './MoodPatterns.jsx'
import SleepTrends from './SleepTrends.jsx'
import Consistency from './Consistency.jsx'
import { MOODS } from './content.js'
import { addDays, bestStreak, dayKey, fmtMin, lastDays, parseKey } from './store.js'
import Icon from './Icon.jsx'
import { completedBetween } from './taskDates.js'

function Practice() {
  const { sessions, minutesByDay, streak, settings, moods, tasks, habits, habitDone } = useData()
  const total = sessions.reduce((s, x) => s + x.minutes, 0)
  const days7 = lastDays(7)
  const max = Math.max(settings.goal, ...days7.map(k => minutesByDay[k] || 0))
  const activeDays = Object.keys(minutesByDay).filter(k => minutesByDay[k] > 0)

  // heatmap: 16 weeks, Monday-first columns ending on this week
  const today = new Date()
  const dow = (today.getDay() + 6) % 7
  const start = addDays(today, -(15 * 7 + dow))
  const cells = Array.from({ length: 16 * 7 }, (_, i) => { const d = addDays(start, i); return { k: dayKey(d), future: d > today } })
  const lvl = m => (m <= 0 ? 0 : m < 5 ? 1 : m < 10 ? 2 : m < 20 ? 3 : 4)

  const moodDays = lastDays(14)
  const moodPts = moodDays.map((k, i) => moods[k] ? [i, moods[k]] : null).filter(Boolean)
  const path = moodPts.map(([i, v], n) => `${n ? 'L' : 'M'}${(i / 13) * 280 + 10},${70 - (v - 1) * 15}`).join(' ')

  const weekAgo = Date.now() - 7 * 864e5
  const tasksDone = completedBetween(tasks, weekAgo)
  const habitRate = habits.length ? Math.round(habits.reduce((s, h) => s + days7.filter(k => habitDone(h, k)).length, 0) / (habits.length * 7) * 100) : null

  const byCat = {}
  sessions.forEach(s => { byCat[s.title] = (byCat[s.title] || 0) + s.minutes })
  const top = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 3)

  return (
    <div>
      <div className="stats">
        <div className="card stat-tile"><Icon name="flame" fill /><b>{streak}</b><span>current streak</span></div>
        <div className="card stat-tile"><Icon name="chart" /><b>{bestStreak(activeDays)}</b><span>best streak</span></div>
        <div className="card stat-tile"><Icon name="clock" /><b>{fmtMin(total)}</b><span>total time</span></div>
        <div className="card stat-tile"><Icon name="lotus" /><b>{sessions.length}</b><span>sessions</span></div>
      </div>

      <h2 className="section">This week</h2>
      <div className="card">
        <div className="bars" role="img" aria-label="Minutes meditated in the last 7 days">
          {days7.map(k => {
            const m = minutesByDay[k] || 0
            return <div key={k} className="bar-col"><span className="bar-val">{m ? Math.round(m) : ''}</span>
              <div className="bar-track"><i className={m >= settings.goal ? 'hit' : ''} style={{ height: `${(m / max) * 100}%` }} /><u style={{ bottom: `${(settings.goal / max) * 100}%` }} /></div>
              <small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small></div>
          })}
        </div>
        <p className="muted small">Line = your {settings.goal} min goal</p>
      </div>

      <h2 className="section">Consistency</h2>
      <div className="card">
        <div className="heat">
          {cells.map(c => <i key={c.k} title={`${c.k}: ${Math.round(minutesByDay[c.k] || 0)} min`} className={`h${c.future ? 'f' : lvl(minutesByDay[c.k] || 0)}`} />)}
        </div>
        <div className="legend muted small">Less <i className="h0" /><i className="h1" /><i className="h2" /><i className="h3" /><i className="h4" /> More</div>
      </div>

      <h2 className="section">Mood · 14 days</h2>
      <div className="card">
        {moodPts.length < 2 ? <p className="muted">Check in on the Today tab each day to see your mood trend.</p> : (
          <svg viewBox="0 0 300 80" className="mood-chart" role="img" aria-label="Mood trend">
            <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            {moodPts.map(([i, v]) => <circle key={i} cx={(i / 13) * 280 + 10} cy={70 - (v - 1) * 15} r="4" fill="var(--accent2)" />)}
          </svg>
        )}
        <div className="muted small between"><span>{MOODS[0][0]} low</span><span>great {MOODS[4][0]}</span></div>
      </div>

      <h2 className="section">Beyond meditation</h2>
      <div className="stats two">
        <div className="card stat-tile"><Icon name="circleCheck" /><b>{tasksDone}</b><span>tasks done (7d)</span></div>
        <div className="card stat-tile"><Icon name="check" /><b>{habitRate === null ? '–' : `${habitRate}%`}</b><span>habit rate (7d)</span></div>
      </div>

      {top.length > 0 && <><h2 className="section">Most practised</h2>
        <div className="card list-card">{top.map(([n, m]) => <div key={n} className="row-item"><span className="grow">{n}</span><span className="muted">{fmtMin(m)}</span></div>)}</div></>}
    </div>
  )
}

const SUBS = { Week: 'Your week across everything.', Month: 'Your month, and how it compares.', Practice: 'Your meditation at a glance.', Phone: 'Where your phone time really goes.', Steady: 'How steady you are at everything.' }
export default function Insights({ initial = 'Week', openBlocker, go }) {
  const [view, setView] = useState(SUBS[initial] ? initial : 'Week')
  return (
    <section>
      <header className="page-head"><h1 className="serif">Insights</h1><p className="muted">{SUBS[view]}</p></header>
      <Segmented options={['Week', 'Month', 'Steady', 'Practice', 'Phone']} value={view} onChange={setView} />
      {view === 'Week' && <><Weekly /><MoodPatterns onGo={go} /><SleepTrends /><TunedCard /></>}
      {view === 'Month' && <><MonthReview onGo={go} /><Awards /></>}
      {view === 'Steady' && <Consistency />}
      {view === 'Practice' && <Practice />}
      {view === 'Phone' && <Phone openBlocker={openBlocker} />}
    </section>
  )
}
