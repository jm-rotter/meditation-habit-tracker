import { MEDITATIONS, MOODS, MOOD_TAGS, PROGRAMS, quoteOfDay } from './content.js'
import { useData, quadrantOf } from './data.jsx'
import { dayKey, greeting } from './store.js'
import { fmtDur } from './phone.js'
import { clock } from './timelog.js'
import { Rings, grad } from './ui.jsx'
import { haptic } from './ux.jsx'
import { programProgress, ProgramCard } from './Programs.jsx'
import Icon from './Icon.jsx'
import { APK_URL, isAndroidWeb, isNative } from './native.js'
import { isDue, weekStartOf } from './habitStats.js'
import { useHabitToggle } from './habitToggle.js'

const FOCUS_TARGET = 50
const C_MIND = '#5eead4', C_FOCUS = '#ffd166', C_HABIT = '#c4a6ff'

export default function Home({ start, go, openSettings, openProgram, openSleep, startFocus, breathe, openCoach }) {
  const { settings, updateSettings, todayMinutes, todayFocus, streak, moods, moodTags, setMood, toggleMoodTag, tasks, toggleTask, habits, habitDone, programs, plans, phone } = useData()
  const today = dayKey()
  const h = new Date().getHours()
  const rec = MEDITATIONS.find(m => m.id === (h < 11 ? 'morning' : h >= 21 ? 'sleep' : h < 14 ? 'focus-reset' : h < 18 ? 'basics' : 'stress'))
  const [q, by] = quoteOfDay()
  const toggleHabit = useHabitToggle()
  const dueHabits = habits.filter(x => isDue(x, today, k => habitDone(x, k), { weekStart: weekStartOf(settings) }))
  const doneHabits = dueHabits.filter(x => habitDone(x, today)).length
  const active = PROGRAMS.map(p => ({ p, pr: programProgress(programs, p) })).filter(x => x.pr.n > 0 && !x.pr.finished)
  const program = active[0]?.p || (!Object.keys(programs).length ? PROGRAMS[0] : null)
  const now = Date.now()
  const upNext = plans.filter(p => p.date === today && !p.done && p.end > now).sort((a, b) => a.start - b.start).slice(0, 2)
  const screen = phone.days[today]?.totalMs
  const focusTasks = tasks.filter(t => !t.done && quadrantOf(t) === 'do' && !upNext.some(p => p.taskId === t.id)).slice(0, 3)
  const mood = moods[today]

  return (
    <section className="home">
      <header className="home-head">
        <div>
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="serif">{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
        </div>
        <button className="icon-btn" onClick={openSettings} aria-label="Settings"><Icon name="gear" /></button>
      </header>

      {isAndroidWeb && !settings.apkBannerHidden && (
        <div className="card apk-banner">
          <span className="apk-emoji">🤖</span>
          <div className="grow"><b>Get the full Android app</b><div className="muted small">Phone insights, the mindful app blocker and a home-screen widget. Export your data first (Settings) to bring it along.</div></div>
          <div className="apk-actions">
            <a className="primary small-btn" href={APK_URL} download>Download</a>
            <button className="ghost small-btn" onClick={() => updateSettings({ apkBannerHidden: true })}>Later</button>
          </div>
        </div>
      )}

      <div className="card today-card">
        <Rings rings={[{ value: todayMinutes / settings.goal, color: C_MIND }, { value: todayFocus / FOCUS_TARGET, color: C_FOCUS }, { value: dueHabits.length ? doneHabits / dueHabits.length : 0, color: C_HABIT }]} />
        <div className="today-legend">
          <div><i style={{ background: C_MIND }} /><span>Mind</span><b>{Math.round(todayMinutes)}<small>/{settings.goal}m</small></b></div>
          <div><i style={{ background: C_FOCUS }} /><span>Focus</span><b>{Math.round(todayFocus)}<small>/{FOCUS_TARGET}m</small></b></div>
          <div><i style={{ background: C_HABIT }} /><span>Habits</span><b>{doneHabits}<small>/{dueHabits.length}</small></b></div>
          <div className="today-chips">
            <span className="pill"><Icon name="flame" size={14} fill /> {streak}d</span>
            {screen != null && <span className="pill alt" onClick={() => go('insights', 'Phone')}>📱 {fmtDur(screen)}</span>}
          </div>
        </div>
      </div>

      <div className="quick-grid">
        <button className="quick-tile" onClick={breathe}><span>🌬️</span><small>Breathe</small></button>
        <button className="quick-tile" onClick={() => go('plan', 'Focus')}><span>🎯</span><small>Focus</small></button>
        <button className="quick-tile" onClick={openSleep}><span>🌙</span><small>Sleep</small></button>
        <button className="quick-tile" onClick={() => go('routine')}><span>✍️</span><small>Routine</small></button>
      </div>

      {isNative && <button className="card coach-card home-coach" onClick={openCoach}>
        <span className="ai-orb">✨</span>
        <div className="grow"><b>Ask your coach</b><div className="muted small">Private AI that knows your habits and runs on your phone</div></div>
        <Icon name="chevron" />
      </button>}

      <button className="feature" style={{ background: grad(rec.hue) }} onClick={() => start({ ...rec, kind: 'guided' })}>
        <span className="med-tag">Suggested for now · {rec.durations[0]}–{rec.durations[rec.durations.length - 1]} min</span>
        <span className="feature-title serif">{rec.title}</span>
        <span className="med-blurb">{rec.blurb}</span>
        <span className="med-play"><Icon name="play" size={18} fill stroke={0} /></span>
      </button>

      {program && <>
        <h2 className="section">{active.length ? 'Continue your program' : 'Start here'}</h2>
        <ProgramCard p={program} onOpen={openProgram} wide />
      </>}

      <h2 className="section">How are you feeling?</h2>
      <div className="moods">
        {MOODS.map(([e, l], i) => (
          <button key={l} className={`mood card ${mood === i + 1 ? 'on' : ''}`} onClick={() => { setMood(i + 1); haptic() }} aria-label={l}>
            <span>{e}</span><small>{l}</small>
          </button>
        ))}
      </div>
      {mood && <div className="chips wrap mood-tags"><span className="muted small">What’s affecting it?</span>{MOOD_TAGS.map(t => <button key={t} className={`chip small-chip ${(moodTags[today] || []).includes(t) ? 'on' : ''}`} onClick={() => toggleMoodTag(t)}>{t}</button>)}</div>}

      {(upNext.length > 0 || focusTasks.length > 0) && <>
        <div className="section-row"><h2 className="section">Up next</h2><button className="link" onClick={() => go('plan')}>Plan</button></div>
        <div className="card list-card">
          {upNext.map(p => (
            <div key={p.id} className="row-item">
              <span className="time-chip">{clock(p.start)}</span><span className="grow">{p.title}</span>
              <button className="mini-add" onClick={() => startFocus({ focus: Math.min(90, Math.max(10, Math.round((p.end - p.start) / 60000))), brk: 5, taskId: p.taskId, label: p.title, sound: 'mix:deep', block: true })} aria-label="Focus"><Icon name="play" size={12} fill stroke={0} /></button>
            </div>
          ))}
          {focusTasks.map(t => (
            <div key={t.id} className="row-item"><button className="check" onClick={() => { toggleTask(t.id); haptic(20) }} aria-label={`Complete ${t.title}`} />
              <span className="grow">{t.title}</span><span className="tag q-do">Do first</span></div>
          ))}
        </div>
      </>}

      <div className="section-row"><h2 className="section">Habits {dueHabits.length > 0 && <small className="muted">{doneHabits}/{dueHabits.length}</small>}</h2><button className="link" onClick={() => go('routine')}>All</button></div>
      <div className="card list-card">
        {habits.length === 0 && <button className="row-item link-row" onClick={() => go('routine')}><span className="grow muted">Get habit ideas based on your data</span><Icon name="chevron" /></button>}
        {habits.length > 0 && !dueHabits.length && <div className="row-item"><span className="grow muted">Nothing due today. Enjoy the breather 🌿</span></div>}
        {dueHabits.slice(0, 5).map(x => (
          <div key={x.id} className="row-item">
            <button className={`check ${habitDone(x, today) ? 'on' : ''}`} style={{ '--c': x.color }} onClick={() => { if (!habitDone(x, today)) toggleHabit(x) }} aria-label={`Toggle ${x.name}`}>{habitDone(x, today) && <Icon name="check" size={16} stroke={3} />}</button>
            <span className="grow">{x.icon} {x.name}</span>{x.auto && <span className="tag auto">auto</span>}
          </div>
        ))}
      </div>

      <blockquote className="quote soft">“{q}”<cite>{by}</cite></blockquote>
    </section>
  )
}
