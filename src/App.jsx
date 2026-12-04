import { useEffect, useRef, useState } from 'react'
import { DataProvider, useData } from './data.jsx'
import { UXProvider, handleBack, useUX } from './ux.jsx'
import Home from './Home.jsx'
import Meditate, { SessionSheet } from './Meditate.jsx'
import Plan from './Plan.jsx'
import Routine from './Habits.jsx'
import Insights from './Progress.jsx'
import Settings from './Settings.jsx'
import Player from './Player.jsx'
import Complete from './Complete.jsx'
import Onboarding from './Onboarding.jsx'
import Sleep from './Sleep.jsx'
import BlockerSetup from './Blocker.jsx'
import { FocusRunner, loadFocusRun } from './Focus.jsx'
import { ProgramSheet } from './Programs.jsx'
import { BREATHING, sessionById } from './content.js'
import { evaluateBadges } from './badges.js'
import { blocker as nativeBlocker, initNative, isNative, setStatusBar, updateWidget } from './native.js'
import { dayKey } from './store.js'
import Icon from './Icon.jsx'
import './index.css'

const TABS = [['home', 'Home', 'home'], ['meditate', 'Meditate', 'lotus'], ['plan', 'Plan', 'grid'], ['routine', 'Routine', 'circleCheck'], ['insights', 'Insights', 'chart']]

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
  const { settings, addSession, completeProgramDay, blocker, todayMinutes, todayFocus, streak, phone, habits, habitDone } = data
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
        else if (what === 'focus' || what === 'focusrun') { if (!loadFocusRun()) go('plan', 'Focus') }
        else if (what === 'sleep') setSleep(true)
        else if (what === 'blocker') setShowBlocker(true)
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
  useEffect(() => { if (isNative) nativeBlocker.configure(blocker) }, [blocker])
  const phoneToday = phone.days[dayKey()]
  const habitsDone = habits.filter(h => habitDone(h, dayKey())).length
  useEffect(() => {
    if (!isNative) return
    updateWidget({ minutes: Math.round(todayMinutes), goal: settings.goal, streak, focus: Math.round(todayFocus), screenMs: phoneToday?.totalMs || 0, habitsDone, habitsTotal: habits.length })
  }, [todayMinutes, settings.goal, streak, todayFocus, phoneToday?.totalMs, habitsDone, habits.length])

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
    home: <Home start={setPick} go={go} openSettings={() => setShowSettings(true)} openProgram={setProgram} openSleep={() => setSleep(true)} startFocus={setFocusRun} breathe={breathe} />,
    meditate: <Meditate start={setPick} openProgram={setProgram} openSleep={() => setSleep(true)} />,
    plan: <Plan startFocus={setFocusRun} initial={sub.plan} key={'plan' + (sub.plan || '')} />,
    routine: <Routine />,
    insights: <Insights initial={sub.insights} key={'ins' + (sub.insights || '')} openBlocker={() => setShowBlocker(true)} />,
  }
  return (
    <div className="app">
      <main key={tab}>{screens[tab]}</main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon name={icon} size={24} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {pick && <SessionSheet item={pick} onClose={() => setPick(null)} onBegin={o => { setPick(null); setRun(o) }} />}
      {program && <ProgramSheet program={program} onClose={() => setProgram(null)} onStart={startProgramDay} />}
      {showSettings && <Settings onClose={() => setShowSettings(false)} installPrompt={installPrompt} onInstall={install} openBlocker={() => { setShowSettings(false); setShowBlocker(true) }} />}
      {showBlocker && <BlockerSetup onClose={() => setShowBlocker(false)} />}
    </div>
  )
}

export default function App() {
  return <DataProvider><UXProvider><Shell /></UXProvider></DataProvider>
}
