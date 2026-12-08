import { Rings } from './ui.jsx'
import Icon from './Icon.jsx'
import { fmtDur } from './phone.js'
import { summarize } from './todayRings.js'
import { tr } from './i18n.js'

const C_MIND = '#5eead4', C_FOCUS = '#ffd166', C_HABIT = 'var(--accent)'
const DOT = { mind: C_MIND, focus: C_FOCUS }

export default function TodaySummary({ habits, mindMin, focusMin, mindGoal, focusGoal, streak, screenMs, allHabits = 0, go }) {
  const s = summarize({ habits, mindMin, focusMin, streak, mindGoal, focusGoal })
  const { done, total, pct } = s.primary
  const chips = (s.showStreak || screenMs != null) && <div className="today-chips">
    {s.showStreak && <span className="pill"><Icon name="flame" size={14} fill /> {streak}d</span>}
    {screenMs != null && <button className="pill alt" onClick={() => go('insights', 'Phone')}>📱 {fmtDur(screenMs)}</button>}
  </div>
  if (!total) return (
    <div className="card today-card today-empty">
      <div className="grow">
        {allHabits > 0
          ? <><b>{tr("Nothing due today")}</b><div className="muted small">{tr("Enjoy the breather.")}</div></>
          : <><b>{tr("No habits yet")}</b><div className="muted small">{tr("Pick one small thing to do each day.")}</div></>}
        {chips}
      </div>
      {!allHabits && <button type="button" className="primary" onClick={() => go('habits', 'Habits')}>{tr("Add a habit")}</button>}
    </div>
  )
  return (
    <div className="card today-card">
      <Rings size={116} stroke={13} rings={[{ value: done / total, color: C_HABIT }]}>
        <div className="ring-num"><b>{done}<small>/{total}</small></b><span>{tr("habits")}</span></div>
      </Rings>
      <div className="today-side">
        <div className="today-small">
          {s.small.map(x => (
            <button type="button" key={x.tab} className="today-stat" onClick={() => go(x.tab)}>
              <span><i style={{ background: DOT[x.tab] }} />{x.label}</span>
              <b>{x.value}<small>{x.goal}</small></b>
            </button>
          ))}
        </div>
        {chips}
      </div>
    </div>
  )
}
