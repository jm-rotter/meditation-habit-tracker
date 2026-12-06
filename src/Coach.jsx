import { useEffect, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { useStored } from './store.js'
import { localAI } from './native.js'
import { COACH_NAME, prompts, useLocalAI } from './ai.js'
import { Toggle } from './ui.jsx'
import { haptic, useBack, useUX } from './ux.jsx'
import Icon from './Icon.jsx'

const gb = b => `${(b / 1e9).toFixed(1)} GB`

/** Download / status panel for the on-device model. Used in Settings and in the Coach. */
export function AISetup({ ai, compact }) {
  const { toast, confirm } = useUX()
  const [wifiOnly, setWifiOnly] = useState(true)
  const [busy, setBusy] = useState(false)
  if (!localAI.available) return <p className="muted small">The AI coach runs on your phone, so it needs the Android app.</p>
  if (ai.state === 'checking') return <p className="muted small">Checking…</p>
  if (!ai.supported && ai.state !== 'ready') return <p className="muted small">This phone has {Math.round((ai.ramMb || 0) / 1024)} GB of memory. The on-device model needs about 6 GB or more.</p>
  const start = async () => {
    setBusy(true)
    try { await localAI.download(wifiOnly); haptic(20); toast('Downloading in the background. You can keep using the app.', { icon: '⬇️', ms: 3500 }) }
    catch (e) { toast(e?.message || 'Could not start the download', { icon: '⚠️', ms: 4000 }) }
    setBusy(false); ai.refresh()
  }
  if (ai.state === 'ready') return (
    <div className="ai-setup ready">
      <div className="row-between"><div><b>✨ Coach ready</b><div className="muted small">{ai.model} · runs offline on this phone</div></div>
        {!compact && <button className="ghost small-btn" onClick={async () => { if (await confirm({ title: 'Delete the AI model?', body: `Frees ${gb(ai.size)}. You can download it again any time.`, danger: true, ok: 'Delete' })) { await localAI.deleteModel(); ai.refresh() } }}>Delete</button>}</div>
    </div>
  )
  if (['downloading', 'paused', 'verifying'].includes(ai.state)) {
    const pct = ai.size ? Math.min(100, (ai.downloaded / ai.size) * 100) : 0
    return (
      <div className="ai-setup">
        <div className="row-between"><b>{ai.state === 'verifying' ? 'Checking the download…' : ai.state === 'paused' ? (ai.pausedReason === 'wifi' ? 'Waiting for Wi-Fi…' : 'Waiting for a connection…') : 'Downloading the coach…'}</b>
          {ai.state !== 'verifying' && <button className="link" onClick={async () => { await localAI.cancelDownload(); ai.refresh() }}>Cancel</button>}</div>
        <div className="ai-bar"><i style={{ width: `${ai.state === 'verifying' ? 100 : pct}%` }} className={ai.state === 'verifying' ? 'pulse' : ''} /></div>
        <div className="muted small">{ai.state === 'verifying' ? 'Making sure the file is intact' : `${gb(ai.downloaded || 0)} of ${gb(ai.size)} · ${Math.round(pct)}%`}</div>
      </div>
    )
  }
  return (
    <div className="ai-setup">
      <div className="ai-pitch">
        <span className="ai-orb">✨</span>
        <div><b>Your private AI coach</b>
          <div className="muted small">Chat about your habits, get ideas made for you, reflections on your journal and a written weekly review. It runs entirely on your phone. Nothing you write leaves the device.</div></div>
      </div>
      {ai.state === 'error' && <p className="ai-error">{ai.error}</p>}
      <div className="row-between"><span className="small">Download on Wi-Fi only</span><Toggle on={wifiOnly} onChange={setWifiOnly} label="Wi-Fi only" /></div>
      <button className="primary" disabled={busy} onClick={start}><Icon name="download" size={18} /> Download coach · {gb(ai.size || 1.6e9)}</button>
      <p className="muted small">One-time download of {ai.model || 'the model'} (Apache-2.0). Needs {gb((ai.size || 1.6e9) + 3e8)} free{ai.freeBytes ? `, you have ${gb(ai.freeBytes)}` : ''}.</p>
    </div>
  )
}

const STARTERS = ['Plan the rest of my day', 'Why do I keep skipping habits?', 'Help me focus right now', 'I feel stressed', 'What should I improve this week?']

/** Full-screen chat with the on-device coach. */
export default function Coach({ onClose }) {
  const d = useData()
  const ai = useLocalAI()
  const [msgs, setMsgs] = useStored('ch.coach', [])
  const [input, setInput] = useState('')
  const [live, setLive] = useState(null) // streaming answer
  const [busy, setBusy] = useState(false)
  const end = useRef()
  const session = useRef(`coach-${Date.now()}`) // one native conversation per visit: follow-ups don't re-read the context
  useBack(true, () => { if (busy) localAI.stop(); onClose() })
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs.length, live])
  useEffect(() => { if (ai.ready) localAI.warmUp() }, [ai.ready])

  const send = async text => {
    const q = (text ?? input).trim()
    if (!q || busy) return
    setInput(''); setBusy(true); setLive('')
    const history = msgs.slice(-6).map(m => ({ role: m.role, text: m.text }))
    setMsgs(m => [...m, { role: 'user', text: q, ts: Date.now() }])
    try {
      const out = await localAI.generate({ system: prompts.chat(d), history, prompt: q, temperature: 0.7, session: session.current }, setLive)
      setMsgs(m => [...m, { role: 'model', text: out.trim() || '…', ts: Date.now() }].slice(-60))
    } catch (e) {
      session.current = `coach-${Date.now()}`
      setMsgs(m => [...m, { role: 'model', text: `Sorry, I couldn't answer that (${e?.message || 'error'}).`, ts: Date.now(), error: true }])
    }
    setLive(null); setBusy(false)
  }

  return (
    <div className="coach">
      <div className="player-top coach-top">
        <button className="icon-btn glass" onClick={onClose} aria-label="Close coach"><Icon name="x" /></button>
        <div className="player-title"><span className="ai-orb sm">✨</span> {COACH_NAME} · your coach</div>
        {msgs.length > 0 && !busy ? <button className="icon-btn glass" onClick={() => { setMsgs([]); session.current = `coach-${Date.now()}` }} aria-label="Clear conversation"><Icon name="trash" size={18} /></button> : <span style={{ width: 42 }} />}
      </div>
      {!ai.ready ? <div className="coach-setup card"><AISetup ai={ai} /></div> : <>
        <div className="coach-log">
          {msgs.length === 0 && <div className="coach-hello">
            <span className="ai-orb lg">✨</span>
            <h2 className="serif">Hi{d.settings.name ? ` ${d.settings.name}` : ''}, I'm {COACH_NAME}.</h2>
            <p className="muted">I know your habits, focus, mood and plans from this app, and I run entirely on your phone. Ask me anything.</p>
          </div>}
          {msgs.map((m, i) => <div key={i} className={`bubble ${m.role} ${m.error ? 'err' : ''}`}>{m.text}</div>)}
          {live != null && <div className="bubble model live">{live || <span className="typing"><i /><i /><i /></span>}</div>}
          {ai.loading && live === '' && <p className="muted small center">Waking up the coach… (first answer takes a few seconds)</p>}
          <div ref={end} />
        </div>
        {msgs.length === 0 && <div className="chips coach-starters">{STARTERS.map(s => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>}
        <form className="coach-input" onSubmit={e => { e.preventDefault(); send() }}>
          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Message your coach" maxLength={600} />
          {busy ? <button type="button" className="icon-btn send" onClick={() => localAI.stop()} aria-label="Stop"><Icon name="pause" size={18} fill stroke={0} /></button>
            : <button className="icon-btn send" disabled={!input.trim()} aria-label="Send"><Icon name="chevron" size={20} stroke={2.6} /></button>}
        </form>
      </>}
      <p className="coach-foot muted small">Private and on-device. The coach can be wrong. It's not medical advice.</p>
    </div>
  )
}
