import { useEffect, useRef, useState } from 'react'
import { MOODS, MOOD_TAGS } from './content.js'
import { useData } from './data.jsx'
import { dayKey, greeting } from './store.js'
import { haptic, useUX } from './ux.jsx'
import GoalCard from './GoalCard.jsx'
import Icon from './Icon.jsx'
import { APK_URL, isAndroidWeb, isFromPlay } from './native.js'
import { isDue, scheduleLabel, scheduleOf, weekStartOf } from './habitStats.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { countOn, goalOf } from './habitAmount.js'
import TodayTasks from './TodayTasks.jsx'
import SleepCheckin from './SleepCheckin.jsx'
import TodaySummary from './TodaySummary.jsx'
import { JournalSheet } from './Journal.jsx'
import { useCalendarEvents } from './calendar.js'
import { plannedForYou } from './plannedForYou.js'

/** one clock for Today: once a minute and when the app comes back */
function useMinute() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 60000)
    const vis = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return now
}

const FOCUS_TARGET = 50
const HOME_HABITS = 6

/**
 * The day plans itself: on the first open after the day starts, today's untimed tasks go into free time
 * (plannedForYou.js), once per day, with Undo. Waits for the calendar so it plans around events.
 */
function useAutoPlan(now, cal) {
  const { tasks, focus, sessions, settings, sleep, phone, updateSettings, updateTask, restoreTasks } = useData()
  const { toast } = useUX()
  const ran = useRef(null)
  useEffect(() => {
    if (cal.access === 'unknown') return
    const p = plannedForYou({ tasks, focus, sessions, events: cal.events, settings, sleep, phoneDays: phone.days }, now)
    if (!p || ran.current === p.day) return
    ran.current = p.day
    updateSettings({ dayPlan: { day: p.day } })
    if (!p.patches.length) return
    const ids = new Set(p.patches.map(x => x.id)), snaps = tasks.filter(t => ids.has(t.id)), n = p.patches.length
    p.patches.forEach(x => updateTask(x.id, x.patch))
    toast(`Planned ${n} task${n === 1 ? '' : 's'} into free time`, { icon: '🗓️', action: { label: 'Undo', onClick: () => restoreTasks(snaps) } })
  }, [now, cal.access, cal.events, tasks, focus, sessions, settings, sleep, phone.days, updateSettings, updateTask, restoreTasks, toast])
}

export default function Home({ go, openSettings, startFocus, openCoach }) {
  const { settings, updateSettings, todayMinutes, todayFocus, streak, moods, moodTags, setMood, toggleMoodTag, habits, habitDone, phone } = useData()
  const now = useMinute()
  const today = dayKey(new Date(now))
  const cal = useCalendarEvents(today)
  useAutoPlan(now, cal)
  const toggleHabit = useHabitToggle(), step = useHabitStep()
  const dueHabits = habits.filter(x => isDue(x, today, k => habitDone(x, k), { weekStart: weekStartOf(settings) }))
  const doneHabits = dueHabits.filter(x => habitDone(x, today)).length
  const screen = phone.days[today]?.totalMs
  const mood = moods[today]
  const [writing, setWriting] = useState(false)

  return (
    <section className="home">
      <header className="home-head">
        <div className="grow">
          <p className="muted">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="serif">{greeting()}{settings.name ? `, ${settings.name}` : ''}</h1>
        </div>
        <div className="head-actions">
          <button className="ai-orb head-orb" onClick={openCoach} aria-label="Ask your coach" title="Ask your coach">✨</button>
          <button className="icon-btn" onClick={openSettings} aria-label="Settings"><Icon name="gear" /></button>
        </div>
      </header>

      {isAndroidWeb && !isFromPlay && !settings.apkBannerHidden && (
        <div className="card apk-banner">
          <span className="apk-emoji">🤖</span>
          <div className="grow"><b>Get the full Android app</b><div className="muted small">Phone insights, the mindful app blocker and a home-screen widget. Export your data first (Settings) to bring it along.</div></div>
          <div className="apk-actions">
            <a className="primary small-btn" href={APK_URL} download>Download</a>
            <button className="ghost small-btn" onClick={() => updateSettings({ apkBannerHidden: true })}>Later</button>
          </div>
        </div>
      )}

      <TodaySummary habits={{ done: doneHabits, total: dueHabits.length }} mindMin={todayMinutes} focusMin={todayFocus} mindGoal={settings.goal} focusGoal={FOCUS_TARGET} streak={streak} screenMs={screen} allHabits={habits.length} go={go} />

      <div className="section-row">
        <h2 className="section">{mood ? 'Today you feel' : 'How are you feeling?'}</h2>
        <button type="button" className="link" onClick={() => setWriting(true)}>Write about it</button>
      </div>
      <div className="moods">
        {MOODS.map(([e, l], i) => (
          <button key={l} className={`mood card ${mood === i + 1 ? 'on' : ''}`} onClick={() => { setMood(i + 1); haptic() }} aria-label={l} aria-pressed={mood === i + 1}>
            <span>{e}</span><small>{l}</small>
          </button>
        ))}
      </div>
      {mood && <div className="chips wrap mood-tags"><span className="muted small">What’s affecting it?</span>{MOOD_TAGS.map(t => <button key={t} className={`chip small-chip ${(moodTags[today] || []).includes(t) ? 'on' : ''}`} onClick={() => toggleMoodTag(t)}>{t}</button>)}</div>}

      <SleepCheckin />

      <div className="section-row">
        <h2 className="section">Habits</h2>
        {habits.length > 0 && <button className="link" onClick={() => go('habits', 'Habits')}>All habits</button>}
      </div>
      <div className="card list-card">
        {habits.length === 0 && <button className="row-item link-row" onClick={() => go('habits', 'Habits')}>
          <span className="row-icon"><Icon name="plus" size={18} stroke={2.4} /></span>
          <span className="grow"><b>Add your first habit</b><span className="muted small block">Small, daily, and it can even track itself</span></span><Icon name="chevron" /></button>}
        {habits.length > 0 && !dueHabits.length && <div className="row-item"><span className="grow muted">Nothing due today. Enjoy the breather 🌿</span></div>}
        {dueHabits.slice(0, HOME_HABITS).map(x => {
          const done = habitDone(x, today), g = goalOf(x)
          if (g) {
            const c = countOn(x, today)
            return (
              <div key={x.id} className={`row-item home-habit ${done ? 'done' : ''}`}>
                <button className={`check amt ${done ? 'on' : ''}`} style={{ '--c': x.color, '--p': Math.min(1, c / g.n) }} onClick={() => { if (!done) step(x) }} aria-label={done ? `Done: ${x.name}, ${c} of ${g.n} ${g.unit}` : `Add one to ${x.name}, ${c} of ${g.n} ${g.unit}`}>{done ? <Icon name="check" size={16} stroke={3} /> : <Icon name="plus" size={14} stroke={3} />}</button>
                <span className="grow">{x.icon} {x.name}{scheduleOf(x).type !== 'daily' && <span className="muted small"> · {scheduleLabel(x)}</span>}<span className="muted small block amt-sub">{c}/{g.n} {g.unit}</span></span>
              </div>
            )
          }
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

      <GoalCard />
      <TodayTasks go={go} startFocus={startFocus} now={now} cal={cal} />
      {writing && <JournalSheet entry={null} onClose={() => setWriting(false)} />}
    </section>
  )
}
