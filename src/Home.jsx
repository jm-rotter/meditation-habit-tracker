import { MEDITATIONS, MOODS, MOOD_TAGS, PROGRAMS } from './content.js'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { dayKey, greeting } from './store.js'
import { fmtDur } from './phone.js'
import { Rings, grad } from './ui.jsx'
import { haptic } from './ux.jsx'
import { programProgress, ProgramCard } from './Programs.jsx'
import Icon from './Icon.jsx'
import { APK_URL, focusTimer, isAndroidWeb, isNative } from './native.js'
import { isDue, scheduleLabel, scheduleOf, weekStartOf } from './habitStats.js'
import { useHabitToggle } from './habitToggle.js'
import TunedCard from './Tuned.jsx'

const FOCUS_TARGET = 50
const C_MIND = '#5eead4', C_FOCUS = '#ffd166', C_HABIT = '#c4a6ff'
const HOME_HABITS = 6
const Q_ORDER = ['do', 'plan']
const breakFor = m => ({ 25: 5, 50: 10, 90: 15 })[m] || Math.max(3, Math.round(m / 5))

export default function Home({ start, go, openSettings, openProgram, openSleep, startFocus, breathe, openCoach }) {
  const { settings, updateSettings, todayMinutes, todayFocus, streak, moods, moodTags, setMood, toggleMoodTag, tasks, toggleTask, habits, habitDone, programs, phone } = useData()
  const today = dayKey()
  const h = new Date().getHours()
  const rec = MEDITATIONS.find(m => m.id === (h < 11 ? 'morning' : h >= 21 ? 'sleep' : h < 14 ? 'focus-reset' : h < 18 ? 'basics' : 'stress'))
  const toggleHabit = useHabitToggle()
  const dueHabits = habits.filter(x => isDue(x, today, k => habitDone(x, k), { weekStart: weekStartOf(settings) }))
  const doneHabits = dueHabits.filter(x => habitDone(x, today)).length
  const allDone = dueHabits.length > 0 && doneHabits === dueHabits.length
  // a program only shows on Today once it's actually in progress; it then replaces the suggestion
  const program = PROGRAMS.map(p => ({ p, pr: programProgress(programs, p) })).find(x => x.pr.n > 0 && !x.pr.finished)
  // next up: the most pressing important task (Do first, then Schedule; earliest due date first)
  const next = tasks.filter(t => !t.done && Q_ORDER.includes(quadrantOf(t)))
    .sort((a, b) => Q_ORDER.indexOf(quadrantOf(a)) - Q_ORDER.indexOf(quadrantOf(b)) || (a.due || '9').localeCompare(b.due || '9'))[0]
  const screen = phone.days[today]?.totalMs
  const mood = moods[today]
  const focusOn = async t => {
    const f = settings.focusLen || 25
    if (isNative) await focusTimer.ensurePermission()
    startFocus({ focus: f, brk: breakFor(f), taskId: t.id, label: t.title, sound: 'mix:deep', block: settings.focusBlock })
  }

  return (
    <section className="home">
      <header className="home-head">
        <div className="grow">
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="serif">{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
        </div>
        <div className="head-actions">
          {isNative && <button className="ai-orb head-orb" onClick={openCoach} aria-label="Ask your coach" title="Ask your coach">✨</button>}
          <button className="icon-btn" onClick={openSettings} aria-label="Settings"><Icon name="gear" /></button>
        </div>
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
            {screen != null && <button className="pill alt" onClick={() => go('insights', 'Phone')}>📱 {fmtDur(screen)}</button>}
          </div>
        </div>
      </div>

      <div className="quick-row">
        <button className="quick-pill" onClick={breathe} aria-label="Breathe for one minute"><span>🌬️</span> Breathe</button>
        <button className="quick-pill" onClick={openSleep}><span>🌙</span> Sleep</button>
        <button className="quick-pill" onClick={() => go('habits', 'Journal')}><span>✍️</span> Journal</button>
      </div>

      <TunedCard />

      <h2 className="section">{mood ? 'Today you feel' : 'How are you feeling?'}</h2>
      <div className="moods">
        {MOODS.map(([e, l], i) => (
          <button key={l} className={`mood card ${mood === i + 1 ? 'on' : ''}`} onClick={() => { setMood(i + 1); haptic() }} aria-label={l} aria-pressed={mood === i + 1}>
            <span>{e}</span><small>{l}</small>
          </button>
        ))}
      </div>
      {mood && <div className="chips wrap mood-tags"><span className="muted small">What’s affecting it?</span>{MOOD_TAGS.map(t => <button key={t} className={`chip small-chip ${(moodTags[today] || []).includes(t) ? 'on' : ''}`} onClick={() => toggleMoodTag(t)}>{t}</button>)}</div>}

      <div className="section-row">
        <h2 className="section">Habits {dueHabits.length > 0 && <small className="muted">{allDone ? 'all done ✓' : `${doneHabits}/${dueHabits.length}`}</small>}</h2>
        {habits.length > 0 && <button className="link" onClick={() => go('habits', 'Habits')}>All habits</button>}
      </div>
      <div className="card list-card">
        {habits.length === 0 && <button className="row-item link-row" onClick={() => go('habits', 'Habits')}>
          <span className="row-icon"><Icon name="plus" size={18} stroke={2.4} /></span>
          <span className="grow"><b>Add your first habit</b><span className="muted small block">Small, daily, and it can even track itself</span></span><Icon name="chevron" /></button>}
        {habits.length > 0 && !dueHabits.length && <div className="row-item"><span className="grow muted">Nothing due today. Enjoy the breather 🌿</span></div>}
        {dueHabits.slice(0, HOME_HABITS).map(x => {
          const done = habitDone(x, today)
          return (
            <div key={x.id} className={`row-item home-habit ${done ? 'done' : ''}`}>
              <button className={`check ${done ? 'on' : ''}`} style={{ '--c': x.color }} onClick={() => { if (!done) toggleHabit(x) }} aria-label={`${done ? 'Done' : 'Mark done'}: ${x.name}`} aria-pressed={done}>{done && <Icon name="check" size={16} stroke={3} />}</button>
              <span className="grow">{x.icon} {x.name}{scheduleOf(x).type !== 'daily' && <span className="muted small"> · {scheduleLabel(x)}</span>}</span>
              {x.auto && <span className="tag auto">auto</span>}
            </div>
          )
        })}
        {dueHabits.length > HOME_HABITS && <button className="row-item link-row muted small" onClick={() => go('habits', 'Habits')}>+{dueHabits.length - HOME_HABITS} more due today</button>}
      </div>

      <div className="section-row"><h2 className="section">Next up</h2><button className="link" onClick={() => go('focus', 'Tasks')}>All tasks</button></div>
      {next ? (
        <div className="card next-card">
          <button className="check" style={{ '--c': `var(--q-${quadrantOf(next)})` }} onClick={() => { toggleTask(next.id); haptic(20) }} aria-label={`Complete ${next.title}`} />
          <div className="grow"><b className="next-title">{next.title}</b><span className={`tag q-${quadrantOf(next)}`}>{QUADRANTS[quadrantOf(next)].title}</span></div>
          <button className="primary small-btn focus-go" onClick={() => focusOn(next)}><Icon name="play" size={14} fill stroke={0} /> Focus</button>
        </div>
      ) : (
        <button className="card next-card next-empty" onClick={() => go('focus', 'Tasks')}>
          <span className="row-icon"><Icon name="target" size={20} /></span>
          <div className="grow"><b>What matters most today?</b><span className="muted small block">Add one important task, then focus on it</span></div>
          <Icon name="chevron" />
        </button>
      )}

      {program ? <>
        <h2 className="section">Continue your program</h2>
        <ProgramCard p={program.p} onOpen={openProgram} wide />
      </> : <>
        <h2 className="section">For your mind</h2>
        <button className="feature" style={{ background: grad(rec.hue) }} onClick={() => start({ ...rec, kind: 'guided' })}>
          <span className="med-tag">Suggested for now · {rec.durations[0]}–{rec.durations[rec.durations.length - 1]} min</span>
          <span className="feature-title serif">{rec.title}</span>
          <span className="med-blurb">{rec.blurb}</span>
          <span className="med-play"><Icon name="play" size={18} fill stroke={0} /></span>
        </button>
      </>}
    </section>
  )
}
