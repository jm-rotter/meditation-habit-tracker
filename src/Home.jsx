import { useEffect, useRef, useState } from 'react'
import { MOODS, MOOD_TAGS } from './content.js'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { haptic, useUX } from './ux.jsx'
import GoalCard from './GoalCard.jsx'
import Icon from './Icon.jsx'
import { APK_URL, isAndroidWeb, isFromPlay } from './native.js'
import { isDue, scheduleLabel, scheduleOf, weekStartOf } from './habitStats.js'
import { todayHabits } from './todayRings.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { countOn, goalOf } from './habitAmount.js'
import TodayTasks from './TodayTasks.jsx'
import SleepCheckin from './SleepCheckin.jsx'
import TodaySummary from './TodaySummary.jsx'
import QuestionsCard from './QuestionsCard.jsx' // feature: q-friction
import { JournalSheet } from './Journal.jsx'
import { useCalendarEvents } from './calendar.js'
import { plannedForYou } from './plannedForYou.js'
import { AutoLine, useAutoLog } from './AutoChanges.jsx'
import { prevOf } from './autoLog.js'
import { tr } from './i18n.js'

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
const HOME_HABITS = 5

/**
 * The day plans itself: on the first open after the day starts, today's untimed tasks go into free time
 * (plannedForYou.js), once per day, recorded in Done for you (with Undo). Waits for the calendar so it plans around events.
 */
function useAutoPlan(now, cal) {
  const { tasks, focus, sessions, settings, sleep, phone, updateSettings, updateTask } = useData()
  const { record } = useAutoLog()
  const ran = useRef(null)
  useEffect(() => {
    if (cal.access === 'unknown') return
    const p = plannedForYou({ tasks, focus, sessions, events: cal.events, settings, sleep, phoneDays: phone.days }, now)
    if (!p || ran.current === p.day) return
    ran.current = p.day
    updateSettings({ dayPlan: { day: p.day } })
    if (!p.patches.length) return
    const n = p.patches.length
    record({ kind: 'plan', text: `Planned ${n} task${n === 1 ? '' : 's'} into free time`, prev: p.patches.map(x => prevOf('tasks', tasks.find(t => t.id === x.id), x.patch)) })
    p.patches.forEach(x => updateTask(x.id, x.patch))
  }, [now, cal.access, cal.events, tasks, focus, sessions, settings, sleep, phone.days, updateSettings, updateTask, record])
}

export default function Home({ go, openSettings, startFocus, openCoach }) {
  const { settings, updateSettings, updateHabit, todayMinutes, todayFocus, streak, moods, moodTags, setMood, toggleMoodTag, habits, habitDone, phone } = useData()
  const { toast } = useUX()
  const now = useMinute()
  const today = dayKey(new Date(now))
  const cal = useCalendarEvents(today)
  useAutoPlan(now, cal)
  const toggleHabit = useHabitToggle(), step = useHabitStep()
  const dueHabits = habits.filter(x => isDue(x, today, k => habitDone(x, k), { weekStart: weekStartOf(settings) }))
  const doneHabits = dueHabits.filter(x => habitDone(x, today)).length
  const card = todayHabits(habits, today, { done: habitDone, weekStart: weekStartOf(settings), hour: new Date(now).getHours(), max: HOME_HABITS })
  // a ticked habit leaves the card, so say so with Undo
  const tick = (x, amount) => {
    const prev = { done: x.done, at: x.at, counts: x.counts, skip: x.skip }
    if (amount) step(x); else toggleHabit(x)
    if (!amount || countOn(x, today) + 1 >= goalOf(x).n) toast(tr("{x_name} done", { x_name: x.name }), { icon: x.icon, action: { label: 'Undo', onClick: () => updateHabit(x.id, prev) } })
  }
  const screen = phone.days[today]?.totalMs
  const mood = moods[today]
  const [writing, setWriting] = useState(false)

  return (
    <section className="home">
      <header className="home-head">
        <div className="grow">
          <h1 className="serif">{new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
        </div>
        <div className="head-actions">
          <button className="ai-orb head-orb" onClick={openCoach} aria-label={tr("Ask your coach")} title={tr("Ask your coach")}><Icon name="sparkle" size={20} /></button>
          <button className="icon-btn" onClick={openSettings} aria-label={tr("Settings")}><Icon name="gear" /></button>
        </div>
      </header>

      {isAndroidWeb && !isFromPlay && !settings.apkBannerHidden && (
        <div className="card apk-banner">
          <span className="apk-emoji">🤖</span>
          <div className="grow"><b>{tr("Get the full Android app")}</b><div className="muted small">{tr("Phone insights, the mindful app blocker and a home-screen widget. Export your data first (Settings) to bring it along.")}</div></div>
          <div className="apk-actions">
            <a className="primary small-btn" href={APK_URL} download>{tr("Download")}</a>
            <button className="ghost small-btn" onClick={() => updateSettings({ apkBannerHidden: true })}>{tr("Later")}</button>
          </div>
        </div>
      )}

      <TodaySummary habits={{ done: doneHabits, total: dueHabits.length }} mindMin={todayMinutes} focusMin={todayFocus} mindGoal={settings.goal} focusGoal={FOCUS_TARGET} streak={streak} screenMs={screen} allHabits={habits.length} go={go} />
      <AutoLine day={today} />

      <div className="section-row">
        <h2 className="section">{mood ? tr("Today you feel {v1}", { v1: MOODS[mood - 1][1].toLowerCase() }) : tr("How are you feeling?")}</h2>
        <button type="button" className="link" onClick={() => setWriting(true)}>{tr("Write about it")}</button>
      </div>
      <div className="card mood-row" role="group" aria-label={tr("Mood")}>
        {MOODS.map(([e, l], i) => (
          <button type="button" key={l} className={mood === i + 1 ? 'on' : ''} onClick={() => { setMood(i + 1); haptic() }} aria-label={l} aria-pressed={mood === i + 1} title={l}>{e}</button>
        ))}
      </div>
      {mood && <div className="chips wrap mood-tags"><span className="muted small">{tr("What’s affecting it?")}</span>{MOOD_TAGS.map(t => <button key={t} className={`chip small-chip ${(moodTags[today] || []).includes(t) ? 'on' : ''}`} onClick={() => toggleMoodTag(t)}>{t}</button>)}</div>}

      <SleepCheckin />
      <QuestionsCard now={now} />

      <div className="section-row">
        <h2 className="section">{tr("Habits")}</h2>
        {habits.length > 0 && <button type="button" className="link" onClick={() => go('habits', 'Habits')}>{[card.more > 0 && `+${card.more} more`, card.show.length > 0 && card.done > 0 && `${card.done} done`].filter(Boolean).join(' · ') || tr("All habits")}</button>}
      </div>
      <div className="card list-card">
        {habits.length === 0 && <button className="row-item link-row" onClick={() => go('habits', 'Habits')}>
          <span className="row-icon"><Icon name="plus" size={18} stroke={2.4} /></span>
          <span className="grow"><b>{tr("Add your first habit")}</b><span className="muted small block">{tr("Small, daily, and it can even track itself")}</span></span><Icon name="chevron" /></button>}
        {habits.length > 0 && !dueHabits.length && <div className="row-item"><span className="grow muted">{tr("Nothing due today. Enjoy the breather 🌿")}</span></div>}
        {dueHabits.length > 0 && !card.show.length && <button className="row-item link-row" onClick={() => go('habits', 'Habits')}><span className="grow">{tr("All {card_done} done today 🌿", { card_done: card.done })}</span><Icon name="chevron" /></button>}
        {card.show.map(x => {
          const g = goalOf(x), c = g && countOn(x, today)
          return (
            <div key={x.id} className="row-item home-habit">
              {g
                ? <button className="check amt" style={{ '--c': x.color, '--p': Math.min(1, c / g.n) }} onClick={() => tick(x, true)} aria-label={tr("Add one to {x_name}, {c} of {g_n} {g_unit}", { x_name: x.name, c, g_n: g.n, g_unit: g.unit })}><Icon name="plus" size={14} stroke={3} /></button>
                : <button className="check" style={{ '--c': x.color }} onClick={() => tick(x)} aria-label={tr("Mark done: {x_name}", { x_name: x.name })} />}
              <span className="grow">{x.icon} {x.name}{scheduleOf(x).type !== 'daily' && <span className="muted small"> · {scheduleLabel(x)}</span>}{g && <span className="muted small block amt-sub">{c}/{g.n} {g.unit}</span>}</span>
              {x.auto && <span className="tag auto">{tr("auto")}</span>}
            </div>
          )
        })}
      </div>

      <GoalCard />
      <TodayTasks go={go} startFocus={startFocus} now={now} cal={cal} />
      {writing && <JournalSheet entry={null} onClose={() => setWriting(false)} />}
    </section>
  )
}
