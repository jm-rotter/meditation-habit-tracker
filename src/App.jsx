import { useEffect, useRef, useState } from 'react'
import { DataProvider, useData } from './data.jsx'
import { UXProvider, handleBack, useUX } from './ux.jsx'
import Home from './Home.jsx'
import { AutoTune } from './Tuned.jsx'
import Meditate, { SessionSheet } from './Meditate.jsx'
import FocusTab from './FocusTab.jsx'
import Habits from './Habits.jsx'
import Insights from './Progress.jsx'
import Settings from './Settings.jsx'
import Player from './Player.jsx'
import Complete from './Complete.jsx'
import Onboarding from './Onboarding.jsx'
import Sleep from './Sleep.jsx'
import BlockerSetup from './Blocker.jsx'
import Coach from './Coach.jsx'
import QuickAdd from './QuickAdd.jsx'
import { listenTaskReminders, snoozePatch as snoozeHour, syncTaskReminders } from './taskReminders.js'
import { bucketOf, todayOrder } from './taskDates.js'
import { FocusRunner, loadFocusRun } from './Focus.jsx'
import { ProgramSheet } from './Programs.jsx'
import { BREATHING, sessionById } from './content.js'
import { evaluateBadges } from './badges.js'
import { blocker as nativeBlocker, initNative, isNative, setStatusBar, updateWidget } from './native.js'
import { dayKey } from './store.js'
import { isDue, weekStartOf } from './habitStats.js'
import { listenHabitReminders, syncHabitReminders } from './habitReminders.js'
import { syncDigest } from './digestNotify.js' // feature: q-daily-digest
import { quietOf } from './digest.js'
import { bedOf, listenBedtimeNudge, syncBedtimeNudge } from './bedtimeNudge.js' // feature: q-bedtime-nudge
import { useHabitToggle } from './habitToggle.js'
import Icon from './Icon.jsx'
import { useAutoBackup } from './BackupCard.jsx'
import { blockerConfig } from './goalBlocks.js'
import './index.css'

// [id, label, icon]. Sub-views (deep links, go(tab, view)): habits: Habits|Journal · focus: Focus|Tasks · insights: Week|Practice|Phone
const TABS = [['home', 'Today', 'home'], ['habits', 'Habits', 'circleCheck'], ['focus', 'Focus', 'target'], ['mind', 'Mind', 'lotus'], ['insights', 'Insights', 'chart']]

function useTheme(theme) {
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#141a3a' : '#f3efe8')
      setStatusBar(dark)
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

/** unlock achievements as data changes; silent on the very first evaluation */
function useBadgeWatcher() {
  const d = useData()
  const { toast } = useUX()
  useAutoBackup() // feature: q-auto-backup
  const first = useRef(Object.keys(d.badges).length === 0)
  useEffect(() => {
    const fresh = evaluateBadges(d).filter(b => b.done && !d.badges[b.id])
    if (!fresh.length) return
    d.unlockBadges(fresh.map(b => b.id))
    if (!first.current) fresh.slice(0, 2).forEach(b => toast(`Achievement unlocked: ${b.title}`, { icon: b.icon, ms: 4000 }))
    first.current = false
  }, [d.sessions, d.focus, d.tasks, d.habits, d.journal, d.moods, d.programs, d.plans, d.time, d.phone]) // eslint-disable-line react-hooks/exhaustive-deps
}

function Shell() {
  const data = useData()
  const { toast } = useUX()
  const { settings, addSession, completeProgramDay, blocker, todayMinutes, todayFocus, streak, phone, habits, habitDone, tasks } = data
  const [tab, setTab] = useState('home')
  const [sub, setSub] = useState({})          // initial sub-view per tab (deep links)
  const [pick, setPick] = useState(null)      // session chosen, awaiting options
  const [run, setRun] = useState(null)        // active meditation
  const [result, setResult] = useState(null)  // finished session
  const [focusRun, setFocusRun] = useState(() => { const r = loadFocusRun(); return r ? { ...r.config, _resume: r } : null })
  const [sleep, setSleep] = useState(false)
  const [program, setProgram] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showBlocker, setShowBlocker] = useState(false)
  const [coach, setCoach] = useState(false)
  const [quick, setQuick] = useState(null) // quick-add sheet (deep link, share-to-app, shortcut, widget)
  const [installPrompt, setInstallPrompt] = useState(null)
  const tabRef = useRef(tab); tabRef.current = tab

  useTheme(settings.theme)
  useBadgeWatcher()

  const go = (t, view) => { setTab(t); if (view) setSub(s => ({ ...s, [t]: view })); window.scrollTo(0, 0) }
  const breathe = () => setRun({ item: { ...BREATHING[0], kind: 'breath' }, minutes: 1, ambient: 'none', voice: false, voiceName: settings.voiceName })

  useEffect(() => {
    let cleanup = () => {}
    initNative({
      onBack: () => handleBack() || (tabRef.current !== 'home' ? (setTab('home'), true) : false),
      onLink: url => {
        const what = url.replace(/^calmhabits:\/\//, '').split(/[/?]/)[0]
        if (what === 'breathe') breathe()
        else if (what === 'focus' || what === 'focusrun') { if (!loadFocusRun()) go('focus', 'Focus') }
        else if (what === 'sleep') setSleep(true)
        else if (what === 'blocker') setShowBlocker(true)
        else if (what === 'coach') setCoach(true)
        else if (what === 'add') { let text = ''; try { text = new URL(url.replace(/^calmhabits:\/\//, 'https://x/')).searchParams.get('text') || '' } catch { /* bad link */ } setQuick({ text, ts: Date.now() }) }
        else if (what === 'home') setTab('home')
      },
    }).then(c => { cleanup = c })
    return () => cleanup()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = e => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  // keep native blocker config + widget in sync with app data
  useEffect(() => { if (isNative) nativeBlocker.configure(blockerConfig(blocker, data.goals, phone)) }, [blocker, data.goals, phone.apps, phone.overrides, phone.days]) // feature: q-goal-blocks
  const phoneToday = phone.days[dayKey()]
  const dueToday = habits.filter(h => isDue(h, dayKey(), k => habitDone(h, k), { weekStart: weekStartOf(settings) }))
  const habitsDone = dueToday.filter(h => habitDone(h, dayKey())).length
  const todayKey = dayKey()
  const todayTasks = tasks.filter(t => !t.done && bucketOf(t, todayKey) === 'today').sort(todayOrder(todayKey))
  useEffect(() => {
    if (!isNative) return
    updateWidget({ minutes: Math.round(todayMinutes), goal: settings.goal, streak, focus: Math.round(todayFocus), screenMs: phoneToday?.totalMs || 0, habitsDone, habitsTotal: dueToday.length, next: todayTasks[0]?.title || '', tasksLeft: todayTasks.length })
  }, [todayMinutes, settings.goal, streak, todayFocus, phoneToday?.totalMs, habitsDone, dueToday.length, todayTasks[0]?.title, todayTasks.length])

  // per-habit reminders: reschedule when anything that shapes them changes; Done action ticks the habit
  const reminderSig = JSON.stringify(habits.map(h => [h.id, h.remind, h.schedule, h.name, h.icon, h.pausedFrom, h.pausedUntil]))
  // feature: q-daily-digest. quiet hours hold per-item reminders; the digest is rescheduled whenever its content changes
  const quiet = quietOf(settings), quietSig = quiet ? `${quiet.from}-${quiet.to}` : ''
  useEffect(() => { if (isNative) syncHabitReminders(habits, quiet) }, [reminderSig, quietSig]) // eslint-disable-line react-hooks/exhaustive-deps
  const taskSig = JSON.stringify(tasks.filter(t => t.time && !t.done).map(t => [t.id, t.title, t.due, t.time, t.subtasks?.length]))
  useEffect(() => { if (isNative) syncTaskReminders(tasks, quiet) }, [taskSig, quietSig]) // eslint-disable-line react-hooks/exhaustive-deps
  const digestSig = !settings.digest ? '' : JSON.stringify([settings.digestTime, settings.weekStartsMonday, todayKey,
    tasks.filter(t => !t.done).map(t => [t.id, t.due, t.today]), habits.map(h => [h.id, h.schedule, h.pausedFrom, h.pausedUntil, h.skip, h.done && Object.keys(h.done).slice(-14)]),
    data.goals.map(g => [g.id, g.rule, g.paused]), Object.keys(data.sleep || {}).length, !!data.sleep?.[todayKey]])
  useEffect(() => { if (isNative) syncDigest({ settings, tasks, habits, goals: data.goals, sleep: data.sleep, habitDone }) }, [digestSig]) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-bedtime-nudge: reschedule when the setting or the suggested bedtime changes; tapping opens the Sleep sheet
  const bedSig = settings.bedNudge?.on ? bedOf(settings.bedNudge, data.sleep, settings.sleepTarget || 8) : ''
  useEffect(() => { syncBedtimeNudge(settings, data.sleep) }, [bedSig, !!settings.bedNudge?.on]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let off = () => {}; listenBedtimeNudge(() => setSleep(true)).then(f => { off = f }); return () => off() }, [])
  const taskRef = useRef(null)
  useEffect(() => { taskRef.current = { tasks, toggleTask: data.toggleTask, updateTask: data.updateTask, toast } })
  useEffect(() => {
    let off = () => {}, dead = false
    listenTaskReminders({
      onDone: id => { const { tasks, toggleTask, toast } = taskRef.current, t = tasks.find(x => x.id === id); if (!t || t.done) return; toggleTask(id); toast(`${t.title} done`, { icon: '✅' }) },
      onSnooze: id => { const { tasks, updateTask, toast } = taskRef.current, t = tasks.find(x => x.id === id); if (!t) return; updateTask(id, snoozeHour()); toast('Snoozed for an hour', { icon: '⏰' }) },
      onTap: () => go('focus', 'Tasks'),
    }).then(f => { if (dead) f(); else off = f })
    return () => { dead = true; off() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const toggleHabitUI = useHabitToggle()
  const reminderRef = useRef(null)
  useEffect(() => { reminderRef.current = { habits, habitDone, toggleHabitUI, toast } })
  useEffect(() => {
    let off = () => {}, dead = false
    listenHabitReminders({
      onDone: id => {
        const { habits, habitDone, toggleHabitUI, toast } = reminderRef.current, h = habits.find(x => x.id === id)
        if (!h || habitDone(h, dayKey())) return
        toggleHabitUI(h)
        toast(`${h.name} done`, { icon: h.icon })
      },
      onTap: () => go('habits', 'Habits'),
    }).then(f => { if (dead) f(); else off = f })
    return () => { dead = true; off() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const install = async () => { installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }
  const startProgramDay = (p, i) => {
    const day = p.days[i], s = sessionById(day.session)
    setProgram(null)
    setPick({ ...s, kind: 'guided', durations: [day.minutes], program: { id: p.id, idx: i } })
  }
  const onEnd = r => {
    const item = run.item
    setRun(null)
    if (!r) return
    addSession({ minutes: r.minutes, title: item.title, kind: item.kind, completed: r.completed })
    if (item.program && r.completed) completeProgramDay(item.program.id, item.program.idx)
    setResult({ ...r, item })
  }

  if (!settings.onboarded) return <Onboarding />
  if (run) return <Player {...run} settings={settings} onEnd={onEnd} />
  if (focusRun) return <FocusRunner config={focusRun} resume={focusRun._resume} onClose={() => setFocusRun(null)} />
  if (sleep) return <Sleep onClose={() => setSleep(false)} />
  if (result) return <Complete result={result} item={result.item} onDone={() => { setResult(null); setTab('home') }} />

  const screens = {
    home: <Home start={setPick} go={go} openSettings={() => setShowSettings(true)} openProgram={setProgram} startFocus={setFocusRun} openCoach={() => setCoach(true)} />,
    habits: <Habits initial={sub.habits} key={'hab' + (sub.habits || '')} />,
    focus: <FocusTab startFocus={setFocusRun} initial={sub.focus} key={'foc' + (sub.focus || '')} />,
    mind: <Meditate start={setPick} openProgram={setProgram} openSleep={() => setSleep(true)} />,
    insights: <Insights initial={sub.insights} key={'ins' + (sub.insights || '')} openBlocker={() => setShowBlocker(true)} go={go} />,
  }
  return (
    <div className="app">
      <AutoTune />
      <main key={tab}>{screens[tab]}</main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon name={icon} size={24} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {pick && <SessionSheet item={pick} onClose={() => setPick(null)} onBegin={o => { setPick(null); setRun(o); data.updateSettings({ voice: o.voice, voiceName: o.voiceName }) }} />}
      {program && <ProgramSheet program={program} onClose={() => setProgram(null)} onStart={startProgramDay} />}
      {showSettings && <Settings onClose={() => setShowSettings(false)} installPrompt={installPrompt} onInstall={install} openBlocker={() => { setShowSettings(false); setShowBlocker(true) }} />}
      {showBlocker && <BlockerSetup onClose={() => setShowBlocker(false)} />}
      {coach && <Coach onClose={() => setCoach(false)} />}
      {quick && <QuickAdd key={quick.ts} initialText={quick.text} onClose={() => setQuick(null)} />}
    </div>
  )
}

export default function App() {
  return <DataProvider><UXProvider><Shell /></UXProvider></DataProvider>
}
