import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { Chips, Sheet, Toggle } from './ui.jsx'
import { VOICES } from './audio.js'
import { APK_URL, isFromPlay, isNative, localAI, setReminder } from './native.js'
import Icon from './Icon.jsx'
import { useUX } from './ux.jsx'
import { AISetup } from './Coach.jsx'
import { useLocalAI } from './ai.js'
import BackupCard from './BackupCard.jsx'
import { setDigest } from './digestNotify.js'

export default function Settings({ onClose, installPrompt, onInstall, openBlocker }) {
  const { settings, updateSettings, exportAll, importAll, resetAll, blocker } = useData()
  const { confirm, toast } = useUX()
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
        <h3 className="label">Coach &amp; auto-tune</h3>
        <AISetup ai={ai} />
        {ai.ready && <div className="row-between"><div><strong>Use the GPU</strong><div className="muted small">Much faster answers. Turn off if replies look garbled. {ai.backend && ai.backend !== 'auto' ? `Using: ${ai.backend}` : ''}</div></div>
          <Toggle on={ai.gpuAllowed !== false} onChange={async v => { await localAI.setGpuAllowed(v); ai.refresh() }} label="Use GPU" /></div>}
        <div className="row-between"><div><strong>Auto-tune my plan</strong><div className="muted small">Adjust goals, habit schedules, reminder times and focus length based on how you're doing. You can undo any change.</div></div>
          <Toggle on={!!settings.autoTune} onChange={v => updateSettings({ autoTune: v })} label="Auto-tune" /></div>
        <h3 className="label">Sound</h3>
        <div className="row-between"><strong>Bell at start &amp; end</strong><Toggle on={settings.bell} onChange={v => updateSettings({ bell: v })} label="Bell" /></div>
        <div className="row-between"><strong>Spoken guidance by default</strong><Toggle on={settings.voice} onChange={v => updateSettings({ voice: v })} label="Voice" /></div>
        <Chips options={Object.keys(VOICES)} value={settings.voiceName} onChange={v => updateSettings({ voiceName: v })} render={k => `${VOICES[k].label} · ${VOICES[k].desc.split(' · ').slice(1).join(' · ')}`} />
        <label className="field">Background volume: <b>{Math.round(settings.ambientVolume * 100)}%</b>
          <input type="range" min="0" max="1" step="0.05" value={settings.ambientVolume} onChange={e => updateSettings({ ambientVolume: +e.target.value })} /></label>
        {isNative && <>
          <h3 className="label">Attention</h3>
          <button className="settings-row" onClick={openBlocker}><span>🛡️</span><div className="grow"><b>Mindful app blocker</b><div className="muted small">{blocker.enabled ? `On · ${blocker.apps.length} apps` : 'Pause before distracting apps open'}</div></div><Icon name="chevron" /></button>
          <h3 className="label">Notifications</h3>
          <div className="row-between"><div><strong>Morning digest</strong><div className="muted small">One note each morning with your tasks, habits and goals. Your other reminders stay as they are.</div></div>
            <Toggle on={!!settings.digest} onChange={async v => { if (v && !(await setDigest(true))) { setMsg('Notifications are blocked. Allow them in system settings.'); return } updateSettings({ digest: v }) }} label="Morning digest" /></div>
          {settings.digest && <label className="field">Digest time<input type="time" value={settings.digestTime} onChange={e => e.target.value && updateSettings({ digestTime: e.target.value })} /></label>}
          <div className="row-between"><div><strong>Quiet hours</strong><div className="muted small">Habit and task reminders wait until they end.</div></div>
            <Toggle on={!!settings.quiet} onChange={v => updateSettings({ quiet: v })} label="Quiet hours" /></div>
          {settings.quiet && <div className="btn-row digest-quiet">
            <label className="field grow">From<input type="time" value={settings.quietFrom} onChange={e => e.target.value && updateSettings({ quietFrom: e.target.value })} /></label>
            <label className="field grow">Until<input type="time" value={settings.quietTo} onChange={e => e.target.value && updateSettings({ quietTo: e.target.value })} /></label></div>}
          <div className="row-between"><strong>Remind me to meditate</strong>
            <Toggle on={settings.reminder} onChange={async v => { const ok = await setReminder(v, settings.reminderTime); if (v && !ok) { setMsg('Notifications are blocked. Allow them in system settings.'); return } updateSettings({ reminder: v }) }} label="Reminder" /></div>
          {settings.reminder && <label className="field">Time<input type="time" value={settings.reminderTime} onChange={async e => { updateSettings({ reminderTime: e.target.value }); await setReminder(true, e.target.value) }} /></label>}
        </>}
        {!isNative && !isFromPlay && <a className="settings-row" href={APK_URL} download><span>🤖</span><div className="grow"><b>Get the Android app</b><div className="muted small">Adds phone insights, the mindful app blocker and a home-screen widget</div></div><Icon name="download" size={18} /></a>}
        {installPrompt && <button className="primary" onClick={onInstall}><Icon name="download" size={18} /> Install app</button>}
        <h3 className="label">Home-screen widget</h3>
        <p className="muted small">{isNative ? 'Long-press your home screen → Widgets → Calm Habits to add today’s rings, streak and a one-tap breathing shortcut.' : 'Available in the Android app.'}</p>
        <h3 className="label">Your data</h3>
        <BackupCard />
        <button className="danger" onClick={async () => { if (await confirm({ title: 'Erase everything?', body: 'All sessions, habits, tasks, journal entries and insights on this device will be deleted. Export a backup first if you might want them.', danger: true, ok: 'Erase' })) { resetAll(); onClose() } }}><Icon name="trash" size={18} /> Erase all data</button>
        {msg && <p className="toast">{msg}</p>}
      </div>
    </Sheet>
  )
}
