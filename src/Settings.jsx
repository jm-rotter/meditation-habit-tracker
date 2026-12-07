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
    <Sheet title="Settings" onClose={onClose} tall>
      <div className="form">
        <label className="field">Your name<input value={settings.name} onChange={e => updateSettings({ name: e.target.value })} placeholder="Optional" maxLength={24} /></label>
        <label className="field">Daily goal: <b>{settings.goal} min</b>
          <input type="range" min="1" max="60" value={settings.goal} onChange={e => updateSettings({ goal: +e.target.value, goalChangedAt: Date.now() })} /></label>
        <h3 className="label">Appearance</h3>
        <Chips options={['auto', 'dark', 'light']} value={settings.theme} onChange={v => updateSettings({ theme: v })} render={v => v[0].toUpperCase() + v.slice(1)} />
        <h3 className="label">Coach</h3>
        <AISetup ai={ai} />
        {ai.ready && <div className="row-between"><div><strong>Use the GPU</strong><div className="muted small">Much faster answers. Turn off if replies look garbled. {ai.backend && ai.backend !== 'auto' ? `Using: ${ai.backend}` : ''}</div></div>
          <Toggle on={ai.gpuAllowed !== false} onChange={async v => { await localAI.setGpuAllowed(v); ai.refresh() }} label="Use GPU" /></div>}
        <h3 className="label">Sound</h3>
        <div className="row-between"><strong>Bell at start &amp; end</strong><Toggle on={settings.bell} onChange={v => updateSettings({ bell: v })} label="Bell" /></div>
        <label className="field">Background volume: <b>{Math.round(settings.ambientVolume * 100)}%</b>
          <input type="range" min="0" max="1" step="0.05" value={settings.ambientVolume} onChange={e => updateSettings({ ambientVolume: +e.target.value })} /></label>
        {isNative && <>
          <h3 className="label">Attention</h3>
          <button className="settings-row" onClick={openBlocker}><span>🛡️</span><div className="grow"><b>Mindful app blocker</b><div className="muted small">{blocker.enabled ? `On · ${blocker.apps.length} apps` : 'Pause before distracting apps open'}</div></div><Icon name="chevron" /></button>
          <h3 className="label">Notifications</h3>
          <div className="row-between"><div><strong>Morning brief</strong><div className="muted small">About 10 min after you usually wake · {clock(briefTime(times))}</div></div>
            <Toggle on={!!settings.digest} onChange={async v => { if (v && !(await allowNotify())) { setMsg('Notifications are blocked. Allow them in system settings.'); return } updateSettings({ digest: v }) }} label="Morning brief" /></div>
          {settings.digest && allowed === false && <button type="button" className="ghost" onClick={async () => { if (!(await allowNotify())) setMsg('Notifications are blocked. Allow them in system settings.') }}>Allow notifications</button>}
          <div className="row-between"><div><strong>Quiet at night</strong><div className="muted small">Reminders wait from {clock(quiet.from)} until you're up</div></div>
            <Toggle on={!!settings.quiet} onChange={v => updateSettings({ quiet: v })} label="Quiet at night" /></div>
        </>}
        {!isNative && !isFromPlay && <a className="settings-row" href={APK_URL} download><span>🤖</span><div className="grow"><b>Get the Android app</b><div className="muted small">Adds phone insights, the mindful app blocker and a home-screen widget</div></div><Icon name="download" size={18} /></a>}
        {installPrompt && <button className="primary" onClick={onInstall}><Icon name="download" size={18} /> Install app</button>}
        {isNative && <><h3 className="label">Home-screen widget</h3>
        <p className="muted small">Long-press your home screen → Widgets → Daylily to add today’s rings, streak and a one-tap breathing shortcut.</p></>}
        <h3 className="label">Your data</h3>
        <BackupCard />
        <p className="muted small">Everything stays on this device. <a href="https://jm-rotter.github.io/meditation-habit-tracker/privacy.html" target="_blank" rel="noreferrer">Privacy policy</a></p>
        <button className="danger" onClick={async () => { if (await confirm({ title: 'Erase everything?', body: 'All sessions, habits, tasks, journal entries and insights on this device will be deleted. Export a backup first if you might want them.', danger: true, ok: 'Erase' })) { resetAll(); onClose() } }}><Icon name="trash" size={18} /> Erase all data</button>
        {msg && <p className="toast">{msg}</p>}
      </div>
    </Sheet>
  )
}
