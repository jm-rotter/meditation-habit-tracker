import { useEffect, useMemo, useRef, useState } from 'react'
import { DataProvider, useData } from './data.jsx'
import { UXProvider, handleBack, useUX } from './ux.jsx'
import Home from './Home.jsx'
import { AutoTune } from './Tuned.jsx'
import { AutoChangesProvider, useAutoLog } from './AutoChanges.jsx' // feature: q-today-calm
import { prevOf } from './autoLog.js'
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
import { FocusRunner, loadFocusRun } from './Focus.jsx'
import { ProgramSheet } from './Programs.jsx'
import { BREATHING, sessionById } from './content.js'
import { evaluateBadges } from './badges.js'
import { blocker as nativeBlocker, calendar, initNative, isNative, phone as nativePhone, setStatusBar, steps as nativeSteps, updateWidget } from './native.js'
import { dayKey } from './store.js'
import { tickText, widgetHabit, widgetPayload } from './widgetData.js'
import { goalOf } from './habitAmount.js'
import { useHabitReminders } from './habitReminders.js'
import { syncDigest, NOTIFY_EVENT, applyBriefReply, BRIEF_EVENT } from './digestNotify.js' // feature: q-daily-digest, q-brief-reply
import { quietOf } from './digest.js'
import { briefTime } from './notifyTimes.js'
import { bedOf, listenBedtimeNudge, syncBedtimeNudge } from './bedtimeNudge.js' // feature: q-bedtime-nudge
import { reslotMessage, reslotMissed, rollMessage, rollMorning } from './autoRoll.js' // feature: q-auto-reschedule
import { agendaFor, setTaskHistory } from './agenda.js'
import { toAgendaItems, useCalendarEvents } from './calendar.js'
import { detectFocus, detectMessage } from './focusDetect.js' // feature: q-focus-detect
import { dateOf, plusDays } from './taskDates.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import Icon from './Icon.jsx'
import { useAutoBackup } from './BackupCard.jsx'
import { blockerConfig } from './goalBlocks.js'
import { setLang, tr, tx, useLang } from './i18n.js'
import './index.css'

// [id, label, icon]. Sub-views (deep links, go(tab, view)): habits: Habits|Journal · focus: Focus|Tasks · insights: Week|Month (Review)|Trends|Phone
// feature: q-focus-detect: last app-level usage sync, and gap keys logged this session (guards overlapping runs)
let phoneSyncAt = 0
const detectedKeys = new Set()

const TABS = [['home', tx('Today'), 'home'], ['habits', tx('Habits'), 'circleCheck'], ['focus', tx('Focus'), 'target'], ['mind', tx('Mind'), 'lotus'], ['insights', tx('Insights'), 'chart']]

function useTheme(theme) {
  useEffect(() => {
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#151413' : '#f6f4ef')
      setStatusBar(dark)
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

/** unlock achievements as data changes; silent on the very first evaluation; at most one toast per app open */
function useBadgeWatcher() {
  const d = useData()
  const { toast } = useUX()
  useAutoBackup() // feature: q-auto-backup
  const first = useRef(Object.keys(d.badges).length === 0), shown = useRef(false)
  useEffect(() => { const f = () => { if (!document.hidden) shown.current = false }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  useEffect(() => {
    const fresh = evaluateBadges(d).filter(b => b.done && !d.badges[b.id])
    if (!fresh.length) return
    d.unlockBadges(fresh.map(b => b.id))
    if (!first.current && !shown.current) { shown.current = true; toast(tr("Achievement unlocked: {v1}", { v1: fresh[0].title }), { icon: fresh[0].icon, ms: 4000 }) }
    first.current = false
  }, [d.sessions, d.focus, d.tasks, d.habits, d.journal, d.moods, d.programs, d.phone]) // eslint-disable-line react-hooks/exhaustive-deps
}

function Shell() {
  const data = useData()
  const { toast } = useUX()
  const { record } = useAutoLog() // feature: q-today-calm · automatic changes report here, not as their own toasts
  const { settings, addSession, completeProgramDay, blocker, phone, habits, habitDone, tasks } = data
  // feature: q-learned-durations: task lengths learned from focus, set during render so every planner below (and the auto-plan effects) sees them; the result is unused on purpose (side effect before children render), do not "clean up"
  useMemo(() => setTaskHistory({ focus: data.focus, tasks }), [data.focus, tasks])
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
  const tickRef = useRef(null) // feature: q-widget-tick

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
        else if (what === 'habit') { setTab('home'); let id = null; try { id = new URL(url.replace(/^calmhabits:\/\//, 'https://x/')).searchParams.get('id') } catch { /* bad link */ } tickRef.current?.(id) }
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
  const todayKey = dayKey()
  const widget = useMemo(() => JSON.stringify(widgetPayload(data)), [data]) // feature: q-widget-plus
  useEffect(() => { if (isNative) updateWidget(JSON.parse(widget)) }, [widget])

  // feature: q-daily-digest. quiet hours hold per-item reminders; the digest is rescheduled whenever its content changes
  const times = { sleep: data.sleep, phoneDays: phone.days, now: new Date() }, quiet = quietOf(settings, times), quietSig = quiet ? `${quiet.from}-${quiet.to}` : ''
  useHabitReminders({ quiet, onTap: () => go('habits', 'Habits') }) // per-habit reminders, only while a habit is still open
  const taskSig = JSON.stringify(tasks.filter(t => t.time && !t.done).map(t => [t.id, t.title, t.due, t.time, t.subtasks?.length]))
  useEffect(() => { if (isNative) syncTaskReminders(tasks, quiet) }, [taskSig, quietSig]) // eslint-disable-line react-hooks/exhaustive-deps
  const [permTick, setPermTick] = useState(0)
  useEffect(() => { const f = () => setPermTick(n => n + 1); window.addEventListener(NOTIFY_EVENT, f); return () => window.removeEventListener(NOTIFY_EVENT, f) }, [])
  const digestSig = !settings.digest ? '' : JSON.stringify([permTick, briefTime(times), settings.weekStartsMonday, todayKey,
    tasks.filter(t => !t.done).map(t => [t.id, t.due, t.today]), habits.map(h => [h.id, h.schedule, h.pausedFrom, h.pausedUntil, h.skip, h.done && Object.keys(h.done).slice(-14)]),
    data.goals.map(g => [g.id, g.rule, g.paused]), Object.keys(data.sleep || {}).length, !!data.sleep?.[todayKey]])
  useEffect(() => { if (isNative) syncDigest({ settings, tasks, habits, goals: data.goals, sleep: data.sleep, phoneDays: phone.days, habitDone }) }, [digestSig]) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-bedtime-nudge: reschedule when the setting or the suggested bedtime changes; tapping opens the Sleep sheet
  const bedSig = settings.bedNudge?.on ? bedOf(settings.bedNudge, data.sleep, settings.sleepTarget || 8) : ''
  useEffect(() => { syncBedtimeNudge(settings, data.sleep) }, [bedSig, !!settings.bedNudge?.on]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let off = () => {}; listenBedtimeNudge(() => setSleep(true)).then(f => { off = f }); return () => off() }, [])
  // feature: q-auto-reschedule: leftovers roll off an overfull Today (once a day), missed timed tasks take the next free slot
  const rollRef = useRef(null)
  const calEvents = useCalendarEvents(todayKey).events
  useEffect(() => { rollRef.current = { tasks, settings, events: calEvents, updateTask: data.updateTask, updateSettings: data.updateSettings, record } })
  useEffect(() => {
    const run = () => {
      const { tasks, settings, events, updateTask, updateSettings, record } = rollRef.current, now = Date.now(), today = dayKey()
      const apply = (kind, from, moves, text) => {
        record({ kind, text, prev: moves.map(m => prevOf('tasks', from.find(t => t.id === m.id), m.patch)) })
        moves.forEach(m => updateTask(m.id, m.patch))
      }
      let list = tasks
      if (settings.rolledOn !== today) {
        const rolled = rollMorning(tasks, today, { focusLen: settings.focusLen })
        updateSettings({ rolledOn: today })
        if (rolled.length) { apply('roll', tasks, rolled, rollMessage(rolled, today)); list = tasks.map(t => ({ ...t, ...rolled.find(m => m.id === t.id)?.patch })) }
      }
      const slots = reslotMissed(list, agendaFor({ tasks: list, events, today, now, focusLen: settings.focusLen }), now, { skip: settings.reslotted || {}, focusLen: settings.focusLen })
      if (slots.length) {
        updateSettings(st => ({ reslotted: { ...Object.fromEntries(Object.entries(st.reslotted || {}).filter(([, v]) => v === today)), ...Object.fromEntries(slots.map(m => [m.id, today])) } }))
        apply('reslot', list, slots, slots.length === 1 ? reslotMessage(slots[0]) : `Moved ${slots.length} missed tasks to later today`)
      }
    }
    run()
    const vis = () => { if (!document.hidden) run() }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])
  // feature: q-steps-auto: a fresh step reading every time the app comes to the front, so walking habits tick themselves
  useEffect(() => {
    if (!isNative) return
    const sync = () => { if (!document.hidden) nativeSteps.getSamples().then(s => { if (s.length) data.mergePhone({ steps: s }) }) }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-friction: questions saved on the Gemini notebook screen move into the app each time it comes to the front
  useEffect(() => {
    if (!isNative) return
    const take = () => { if (!document.hidden) nativeBlocker.takeQuestions().then(q => data.addQuestions(q)) }
    take()
    document.addEventListener('visibilitychange', take)
    return () => document.removeEventListener('visibilitychange', take)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-focus-detect: usage syncs on open (at most every 15 min); after each sync, phone-down time during a
  // planned task today or yesterday logs itself as focus, recorded in Done for you (AutoChanges.jsx) with Undo. Logged keys stay in settings.focusSeen.
  const detectRef = useRef(null)
  useEffect(() => { detectRef.current = { tasks, focus: data.focus, phoneDays: phone.days, settings, addFocus: data.addFocus, updateSettings: data.updateSettings, record } })
  useEffect(() => {
    if (!isNative) return
    const sync = () => {
      if (document.hidden || Date.now() - phoneSyncAt < 15 * 60000) return
      phoneSyncAt = Date.now()
      nativePhone.hasAccess().then(ok => (ok ? nativePhone.getUsage(2).then(data.mergePhone) : null)).catch(() => {})
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!isNative || !phone.syncedAt || loadFocusRun()) return // a running round logs itself
    let live = true
    ;(async () => {
      const today = dayKey(), days = [plusDays(today, -1), today]
      const { granted } = await calendar.status()
      const raw = granted ? await calendar.events(dateOf(plusDays(today, -2)).getTime(), dateOf(plusDays(today, 2)).getTime()) : []
      if (!live) return
      const { tasks, focus, phoneDays, settings, addFocus, updateSettings, record } = detectRef.current
      const seen = { ...settings.focusSeen, ...Object.fromEntries([...detectedKeys].map(k => [k, today])) }
      const found = days.flatMap(day => detectFocus({ day, tasks, focus, events: toAgendaItems(raw, day), gaps: phoneDays[day]?.screenOff, seen, focusLen: settings.focusLen }))
      if (!found.length) return
      found.forEach(f => detectedKeys.add(f.gapKey))
      const added = found.map(addFocus)
      updateSettings(st => ({ focusSeen: { ...Object.fromEntries(Object.entries(st.focusSeen || {}).filter(([, d]) => d >= days[0])), ...Object.fromEntries(found.map(f => [f.gapKey, f.date])) } }))
      record({ kind: 'focus', text: detectMessage(found), prev: added.map(f => ({ store: 'focus', id: f.id, fields: null })) })
    })()
    return () => { live = false }
  }, [phone.syncedAt])
  const taskRef = useRef(null)
  useEffect(() => { taskRef.current = { tasks, toggleTask: data.toggleTask, updateTask: data.updateTask, toast } })
  useEffect(() => {
    let off = () => {}, dead = false
    listenTaskReminders({
      onDone: id => { const { tasks, toggleTask, toast } = taskRef.current, t = tasks.find(x => x.id === id); if (!t || t.done) return; toggleTask(id); toast(tr("{t_title} done", { t_title: t.title }), { icon: '✅' }) },
      onSnooze: id => { const { tasks, updateTask, toast } = taskRef.current, t = tasks.find(x => x.id === id); if (!t) return; updateTask(id, snoozeHour()); toast(tr("Snoozed for an hour"), { icon: '⏰' }) },
      onTap: () => go('focus', 'Tasks'),
    }).then(f => { if (dead) f(); else off = f })
    return () => { dead = true; off() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-brief-reply · the brief's reply ('gym at 7, report, call mum') becomes today's tasks; any brief action opens Today
  const replyRef = useRef(null)
  useEffect(() => { replyRef.current = { tasks, focus: data.focus, sessions: data.sessions, focusLen: data.settings.focusLen || 25, addTask: data.addTask, updateTask: data.updateTask, removeTask: data.removeTask, restoreTasks: data.restoreTasks, toast } })
  useEffect(() => {
    if (!isNative) return
    const brief = () => { go('home'); applyBriefReply(replyRef.current) }
    applyBriefReply(replyRef.current) // a reply that launched the app (the app opens on Today)
    window.addEventListener(BRIEF_EVENT, brief)
    return () => window.removeEventListener(BRIEF_EVENT, brief)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // feature: q-widget-tick · a widget row (calmhabits://habit?id=) ticks that habit if it's still open; amount habits add one step
  const toggleHabitUI = useHabitToggle(), stepHabitUI = useHabitStep()
  useEffect(() => {
    tickRef.current = id => {
      const h = widgetHabit(data, id)
      if (!h) return
      const prev = { done: h.done, at: h.at, counts: h.counts, skip: h.skip }, text = tickText(h)
      if (goalOf(h)) stepHabitUI(h); else toggleHabitUI(h)
      toast(text, { icon: h.icon, action: { label: 'Undo', onClick: () => data.updateHabit(h.id, prev) } })
    }
  })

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
      <nav className="tabbar" aria-label={tr("Main")}>
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon name={icon} size={24} /><span>{tr(label)}</span>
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

/** keeps the app's language in step with Settings; the Shell below remounts when it changes, so nothing keeps stale text */
function LangSync() { const { settings } = useData(); useEffect(() => { setLang(settings.lang || 'auto') }, [settings.lang]); return null }

export default function App() {
  const lang = useLang()
  return <DataProvider><UXProvider><AutoChangesProvider><LangSync /><Shell key={lang} /></AutoChangesProvider></UXProvider></DataProvider>
}
