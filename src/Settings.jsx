import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { Chips, Sheet, Toggle } from './ui.jsx'
import { APK_URL, isFromPlay, isNative, localAI } from './native.js'
import Icon from './Icon.jsx'
import { useUX } from './ux.jsx'
import { AISetup } from './Coach.jsx'
import { useLocalAI } from './ai.js'
import BackupCard from './BackupCard.jsx'
import { allowNotify, notifyAllowed, NOTIFY_EVENT } from './digestNotify.js'
import { clock } from './digest.js'
import { briefTime, quietWindow } from './notifyTimes.js'
import { LANGS, LANG_NAMES, tr, tx } from './i18n.js'

export default function Settings({ onClose, installPrompt, onInstall, openBlocker }) {
  const { settings, updateSettings, resetAll, blocker, sleep, phone } = useData()
  const times = { sleep, phoneDays: phone.days }, quiet = quietWindow(times)
  const [allowed, setAllowed] = useState(null)
  useEffect(() => { const f = () => notifyAllowed().then(setAllowed); f(); window.addEventListener(NOTIFY_EVENT, f); return () => window.removeEventListener(NOTIFY_EVENT, f) }, [])
  const { confirm } = useUX()
  const [msg, setMsg] = useState('')
  const ai = useLocalAI()
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 3000); return () => clearTimeout(t) }, [msg])

  return (
    <Sheet title={tr("Settings")} onClose={onClose} tall>
      <div className="form">
        <label className="field">{tr("Your name")}<input value={settings.name} onChange={e => updateSettings({ name: e.target.value })} placeholder={tr("Optional")} maxLength={24} /></label>
        <label className="field">{tr("Daily goal:")} <b>{tr("{settings_goal} min", { settings_goal: settings.goal })}</b>
          <input type="range" min="1" max="60" value={settings.goal} onChange={e => updateSettings({ goal: +e.target.value, goalChangedAt: Date.now() })} /></label>
        <h3 className="label">{tr("Appearance")}</h3>
        <Chips options={['auto', 'dark', 'light']} value={settings.theme} onChange={v => updateSettings({ theme: v })} render={v => tr({ auto: tx('Auto'), dark: tx('Dark'), light: tx('Light') }[v])} />
        {LANGS.length > 0 && <><h3 className="label">{tr("Language")}</h3>
        <Chips options={['auto', 'en', ...LANGS.filter(c => c !== 'en')]} value={settings.lang || 'auto'} onChange={v => updateSettings({ lang: v })} render={v => (v === 'auto' ? tr('Same as phone') : LANG_NAMES[v] || v)} /></>}
        <h3 className="label">{tr("Coach")}</h3>
        <AISetup ai={ai} />
        {ai.ready && <div className="row-between"><div><strong>{tr("Use the GPU")}</strong><div className="muted small">{tr("Much faster answers. Turn off if replies look garbled.")} {ai.backend && ai.backend !== 'auto' ? tr("Using: {ai_backend}", { ai_backend: ai.backend }) : ''}</div></div>
          <Toggle on={ai.gpuAllowed !== false} onChange={async v => { await localAI.setGpuAllowed(v); ai.refresh() }} label={tr("Use GPU")} /></div>}
        <h3 className="label">{tr("Sound")}</h3>
        <div className="row-between"><strong>{tr("Bell at start & end")}</strong><Toggle on={settings.bell} onChange={v => updateSettings({ bell: v })} label={tr("Bell")} /></div>
        <label className="field">{tr("Background volume:")} <b>{Math.round(settings.ambientVolume * 100)}%</b>
          <input type="range" min="0" max="1" step="0.05" value={settings.ambientVolume} onChange={e => updateSettings({ ambientVolume: +e.target.value })} /></label>
        {isNative && <>
          <h3 className="label">{tr("Attention")}</h3>
          <button className="settings-row" onClick={openBlocker}><span>🛡️</span><div className="grow"><b>{tr("Mindful app blocker")}</b><div className="muted small">{blocker.enabled ? tr("On · {blocker_apps_length} apps", { blocker_apps_length: blocker.apps.length }) : tr("Pause before distracting apps open")}</div></div><Icon name="chevron" /></button>
          <h3 className="label">{tr("Notifications")}</h3>
          <div className="row-between"><div><strong>{tr("Morning brief")}</strong><div className="muted small">{tr("About 10 min after you usually wake · {v1}", { v1: clock(briefTime(times)) })}</div></div>
            <Toggle on={!!settings.digest} onChange={async v => { if (v && !(await allowNotify())) { setMsg('Notifications are blocked. Allow them in system settings.'); return } updateSettings({ digest: v }) }} label={tr("Morning brief")} /></div>
          {settings.digest && allowed === false && <button type="button" className="ghost" onClick={async () => { if (!(await allowNotify())) setMsg('Notifications are blocked. Allow them in system settings.') }}>{tr("Allow notifications")}</button>}
          <div className="row-between"><div><strong>{tr("Quiet at night")}</strong><div className="muted small">{tr("Reminders wait from {v1} until you're up", { v1: clock(quiet.from) })}</div></div>
            <Toggle on={!!settings.quiet} onChange={v => updateSettings({ quiet: v })} label={tr("Quiet at night")} /></div>
        </>}
        {!isNative && !isFromPlay && <a className="settings-row" href={APK_URL} download><span>🤖</span><div className="grow"><b>{tr("Get the Android app")}</b><div className="muted small">{tr("Adds phone insights, the mindful app blocker and a home-screen widget")}</div></div><Icon name="download" size={18} /></a>}
        {installPrompt && <button className="primary" onClick={onInstall}><Icon name="download" size={18} /> {tr("Install app")}</button>}
        {isNative && <><h3 className="label">{tr("Home-screen widget")}</h3>
        <p className="muted small">{tr("Long-press your home screen → Widgets → Daylily to add today’s rings, streak and a one-tap breathing shortcut.")}</p></>}
        <h3 className="label">{tr("Your data")}</h3>
        <BackupCard />
        <p className="muted small">{tr("Everything stays on this device.")} <a href="https://jm-rotter.github.io/meditation-habit-tracker/privacy.html" target="_blank" rel="noreferrer">{tr("Privacy policy")}</a></p>
        <button className="danger" onClick={async () => { if (await confirm({ title: 'Erase everything?', body: 'All sessions, habits, tasks, journal entries and insights on this device will be deleted. Export a backup first if you might want them.', danger: true, ok: 'Erase' })) { resetAll(); onClose() } }}><Icon name="trash" size={18} /> {tr("Erase all data")}</button>
        {msg && <p className="toast">{msg}</p>}
      </div>
    </Sheet>
  )
}
