import { useEffect, useState } from 'react'
import { DataProvider, useData } from './data.jsx'
import Home from './Home.jsx'
import Meditate, { SessionSheet } from './Meditate.jsx'
import Tasks from './Tasks.jsx'
import Habits from './Habits.jsx'
import Progress from './Progress.jsx'
import Settings from './Settings.jsx'
import Player from './Player.jsx'
import Complete from './Complete.jsx'
import Onboarding from './Onboarding.jsx'
import Icon from './Icon.jsx'
import './index.css'

const TABS = [['home', 'Home', 'home'], ['meditate', 'Meditate', 'lotus'], ['tasks', 'Priorities', 'grid'], ['habits', 'Routine', 'circleCheck'], ['progress', 'Insights', 'chart']]

function Shell() {
  const { settings, addSession } = useData()
  const [tab, setTab] = useState('home')
  const [pick, setPick] = useState(null)      // item chosen, awaiting options
  const [run, setRun] = useState(null)        // active session {item, minutes, ambient, voice}
  const [result, setResult] = useState(null)  // finished session
  const [showSettings, setShowSettings] = useState(false)
  const [installPrompt, setInstallPrompt] = useState(null)

  useEffect(() => {
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#141a3a' : '#f3efe8')
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])

  useEffect(() => {
    const h = e => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', h)
    return () => window.removeEventListener('beforeinstallprompt', h)
  }, [])

  const install = async () => { installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null) }

  const onEnd = r => {
    const item = run.item
    setRun(null)
    if (!r) return
    addSession({ minutes: r.minutes, title: item.title, kind: item.kind, completed: r.completed })
    setResult({ ...r, item })
  }

  if (!settings.onboarded) return <Onboarding />
  if (run) return <Player {...run} settings={settings} onEnd={onEnd} />
  if (result) return <Complete result={result} item={result.item} onDone={() => { setResult(null); setTab('home') }} />

  const screens = {
    home: <Home start={setPick} go={setTab} openSettings={() => setShowSettings(true)} />,
    meditate: <Meditate start={setPick} />,
    tasks: <Tasks />,
    habits: <Habits />,
    progress: <Progress />,
  }
  return (
    <div className="app">
      <main key={tab}>{screens[tab]}</main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo(0, 0) }}>
            <Icon name={icon} size={24} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {pick && <SessionSheet item={pick} onClose={() => setPick(null)} onBegin={o => { setPick(null); setRun(o) }} />}
      {showSettings && <Settings onClose={() => setShowSettings(false)} installPrompt={installPrompt} onInstall={install} />}
    </div>
  )
}

export default function App() {
  return <DataProvider><Shell /></DataProvider>
}
