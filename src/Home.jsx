import { MEDITATIONS, MOODS, BREATHING, quoteOfDay } from './content.js'
import { useData, quadrantOf } from './data.jsx'
import { dayKey, greeting, lastDays, fmtMin } from './store.js'
import { Ring, grad } from './ui.jsx'
import Icon from './Icon.jsx'

export default function Home({ start, go, openSettings }) {
  const { settings, todayMinutes, streak, moods, setMood, tasks, toggleTask, habits, toggleHabit, minutesByDay, habitDone } = useData()
  const today = dayKey()
  const h = new Date().getHours()
  const rec = h < 11 ? MEDITATIONS.find(m => m.id === 'morning') : h >= 20 ? MEDITATIONS.find(m => m.id === 'sleep') : h < 16 ? MEDITATIONS.find(m => m.id === 'basics') : MEDITATIONS.find(m => m.id === 'stress')
  const focus = tasks.filter(t => !t.done && quadrantOf(t) === 'do').slice(0, 3)
  const [q, by] = quoteOfDay()
  const week = lastDays(7).reduce((s, k) => s + (minutesByDay[k] || 0), 0)
  const doneHabits = habits.filter(x => habitDone(x, today)).length

  return (
    <section>
      <header className="home-head">
        <div>
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="serif">{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
        </div>
        <button className="icon-btn" onClick={openSettings} aria-label="Settings"><Icon name="gear" /></button>
      </header>

      <div className="card hero-card">
        <Ring value={todayMinutes / settings.goal} size={116}>
          <b className="big-num">{Math.round(todayMinutes)}</b><span className="muted small">/ {settings.goal} min</span>
        </Ring>
        <div className="hero-side">
          <div className="pill"><Icon name="flame" size={16} fill /> {streak} day streak</div>
          <div className="muted small">{fmtMin(week)} this week</div>
          <div className="muted small">{todayMinutes >= settings.goal ? 'Daily goal reached 🎉' : `${Math.max(0, settings.goal - Math.round(todayMinutes))} min to your goal`}</div>
        </div>
      </div>

      <button className="feature" style={{ background: grad(rec.hue) }} onClick={() => start({ ...rec, kind: 'guided' })}>
        <span className="med-tag">Suggested for now</span>
        <span className="feature-title serif">{rec.title}</span>
        <span className="med-blurb">{rec.blurb}</span>
        <span className="med-play"><Icon name="play" size={18} fill stroke={0} /></span>
      </button>

      <div className="quick">
        <button className="card quick-btn" onClick={() => start({ ...BREATHING[0], kind: 'breath' })}><Icon name="sparkle" /> 1-min breather</button>
        <button className="card quick-btn" onClick={() => go('meditate')}><Icon name="lotus" /> Browse all</button>
      </div>

      <h2 className="section">How are you feeling?</h2>
      <div className="moods">
        {MOODS.map(([e, l], i) => (
          <button key={l} className={`mood card ${moods[today] === i + 1 ? 'on' : ''}`} onClick={() => setMood(i + 1)} aria-label={l}>
            <span>{e}</span><small>{l}</small>
          </button>
        ))}
      </div>

      <div className="section-row"><h2 className="section">Today’s focus</h2><button className="link" onClick={() => go('tasks')}>Matrix</button></div>
      <div className="card list-card">
        {focus.length === 0 && <p className="muted pad">Nothing urgent &amp; important. Add one in your matrix.</p>}
        {focus.map(t => (
          <label key={t.id} className="row-item"><button className="check" onClick={() => toggleTask(t.id)} aria-label={`Complete ${t.title}`} />
            <span className="grow">{t.title}</span><span className="tag q-do">Do first</span></label>
        ))}
      </div>

      <div className="section-row"><h2 className="section">Habits {habits.length > 0 && <small className="muted">{doneHabits}/{habits.length}</small>}</h2><button className="link" onClick={() => go('habits')}>All</button></div>
      <div className="card list-card">
        {habits.length === 0 && <p className="muted pad">Build a routine. Add your first habit.</p>}
        {habits.slice(0, 4).map(x => (
          <div key={x.id} className="row-item">
            <button className={`check ${habitDone(x, today) ? 'on' : ''}`} style={{ '--c': x.color }} onClick={() => !habitDone(x, today) && toggleHabit(x.id)} aria-label={`Toggle ${x.name}`}>{habitDone(x, today) && <Icon name="check" size={16} stroke={3} />}</button>
            <span className="grow">{x.icon} {x.name}</span>
          </div>
        ))}
      </div>

      <blockquote className="quote soft">“{q}”<cite>{by}</cite></blockquote>
    </section>
  )
}
