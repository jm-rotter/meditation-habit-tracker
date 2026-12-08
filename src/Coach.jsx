import { Fragment, useEffect, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { useStored } from './store.js'
import { isNative, localAI } from './native.js'
import { COACH_NAME, prompts, useLocalAI } from './ai.js'
import { ACTION_RULES, classify, freshEdit, labelOf, parseActions, stripActions } from './coachActions.js'
import { Toggle } from './ui.jsx'
import { haptic, useBack, useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { useRunCommand } from './QuickAdd.jsx'
import { ensureReminderPermission } from './habitReminders.js'
import { tr } from './i18n.js'

const gb = b => `${(b / 1e9).toFixed(1)} GB`

/** Download / status panel for the on-device model. Used in Settings and in the Coach. */
export function AISetup({ ai, compact }) {
  const { toast, confirm } = useUX()
  const [wifiOnly, setWifiOnly] = useState(true)
  const [busy, setBusy] = useState(false)
  if (!localAI.available) return <p className="muted small">{tr("The AI coach runs on your phone, so it needs the Android app.")}</p>
  if (ai.state === 'checking') return <p className="muted small">{tr("Checking…")}</p>
  if (!ai.supported && ai.state !== 'ready') return <p className="muted small">{tr("This phone has")} {Math.round((ai.ramMb || 0) / 1024)} {tr("GB of memory. The on-device model needs about 6 GB or more.")}</p>
  const start = async () => {
    setBusy(true)
    try { await localAI.download(wifiOnly); haptic(20); toast(tr("Downloading in the background. You can keep using the app."), { icon: '⬇️', ms: 3500 }) }
    catch (e) { toast(e?.message || tr("Could not start the download"), { icon: '⚠️', ms: 4000 }) }
    setBusy(false); ai.refresh()
  }
  if (ai.state === 'ready') return (
    <div className="ai-setup ready">
      <div className="row-between"><div><b>{tr("Coach ready")}</b><div className="muted small">{tr("{ai_model} · runs offline on this phone", { ai_model: ai.model })}</div></div>
        {!compact && <button className="ghost small-btn" onClick={async () => { if (await confirm({ title: 'Delete the AI model?', body: `Frees ${gb(ai.size)}. You can download it again any time.`, danger: true, ok: 'Delete' })) { await localAI.deleteModel(); ai.refresh() } }}>{tr("Delete")}</button>}</div>
    </div>
  )
  if (['downloading', 'paused', 'verifying'].includes(ai.state)) {
    const pct = ai.size ? Math.min(100, (ai.downloaded / ai.size) * 100) : 0
    return (
      <div className="ai-setup">
        <div className="row-between"><b>{ai.state === 'verifying' ? tr("Checking the download…") : ai.state === 'paused' ? (ai.pausedReason === 'wifi' ? tr("Waiting for Wi-Fi…") : tr("Waiting for a connection…")) : tr("Downloading the coach…")}</b>
          {ai.state !== 'verifying' && <button className="link" onClick={async () => { await localAI.cancelDownload(); ai.refresh() }}>{tr("Cancel")}</button>}</div>
        <div className="ai-bar"><i style={{ width: `${ai.state === 'verifying' ? 100 : pct}%` }} className={ai.state === 'verifying' ? 'pulse' : ''} /></div>
        <div className="muted small">{ai.state === 'verifying' ? tr("Making sure the file is intact") : tr("{v1} of {v2} · {v3}%", { v1: gb(ai.downloaded || 0), v2: gb(ai.size), v3: Math.round(pct) })}</div>
      </div>
    )
  }
  return (
    <div className="ai-setup">
      <div className="ai-pitch">
        <span className="ai-orb"><Icon name="sparkle" size={20} /></span>
        <div><b>{tr("Your private AI coach")}</b>
          <div className="muted small">{tr("Chat about your habits, get ideas made for you, reflections on your journal and a written weekly review. It runs entirely on your phone. Nothing you write leaves the device.")}</div></div>
      </div>
      {ai.state === 'error' && <p className="ai-error">{ai.error}</p>}
      <div className="row-between"><span className="small">{tr("Download on Wi-Fi only")}</span><Toggle on={wifiOnly} onChange={setWifiOnly} label={tr("Wi-Fi only")} /></div>
      <button className="primary" disabled={busy} onClick={start}><Icon name="download" size={18} /> {tr("Download coach ·")} {gb(ai.size || 1.6e9)}</button>
      <p className="muted small">{tr("One-time download of")} {ai.model || tr("the model")} {tr("(Apache-2.0). Needs")} {gb((ai.size || 1.6e9) + 3e8)} {tr("free")}{ai.freeBytes ? tr(", you have {v1}", { v1: gb(ai.freeBytes) }) : ''}.</p>
    </div>
  )
}

const STARTERS = ['Plan the rest of my day', 'Why do I keep skipping habits?', 'Help me focus right now', 'I feel stressed', 'What should I improve this week?']
const DO_STARTERS = ['Call mum tomorrow 6pm', 'Meditate every morning', 'Under 1h of YouTube a day', 'I want to read more']
const KIND = { task: ['check', 'Task'], habit: ['repeat', 'Habit'], goal: ['target', 'Goal'], edit: ['edit', 'Change'] }
const VERB = { move: 'Move', done: 'Done', delete: 'Delete', rest: 'Rest', pause: 'Pause', resume: 'Resume', rename: 'Rename' }
const NO_CHAT = localAI.available ? 'Download the coach to chat.' : 'Download the coach in the Android app to chat.'

/** one suggested action: what will be added (or changed), and a button that turns into "Added" / "Done" */
function ActionCard({ a, added, onAdd }) {
  const label = labelOf(a), edit = a.type === 'edit'
  const body = edit ? label : label.slice(label.indexOf(': ') + 2)
  const [icon, kind] = KIND[a.type]
  return (
    <div className={`coach-act ${added ? 'added' : ''}`}>
      <span className="coach-act-icon" aria-hidden="true"><Icon name={icon} size={16} stroke={2.4} /></span>
      <div className="grow coach-act-text"><span className="muted small">{kind}</span><b>{body}</b></div>
      {added ? <span className="coach-act-done small" aria-live="polite"><Icon name="check" size={14} stroke={2.6} /> {edit ? tr("Done") : tr("Added")}</span>
        : <button type="button" className="primary small-btn" onClick={onAdd} aria-label={label}>{edit ? VERB[a.payload.kind] : tr("Add")}</button>}
    </div>
  )
}

/** Full-screen coach: turns what you say into tasks, habits and goals; chats once the on-device model is ready. */
export default function Coach({ onClose }) {
  const d = useData()
  const { toast } = useUX()
  const ai = useLocalAI()
  const run = useRunCommand()
  const [msgs, setMsgs] = useStored('ch.coach', [])
  const [input, setInput] = useState('')
  const [live, setLive] = useState(null) // streaming answer
  const [busy, setBusy] = useState(false)
  const [setupOpen, setSetupOpen] = useState(false)
  const end = useRef()
  const session = useRef(`coach-${Date.now()}`) // one native conversation per visit: follow-ups don't re-read the context
  useBack(true, () => { if (busy) localAI.stop(); onClose() })
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [msgs.length, live])
  useEffect(() => { if (ai.ready) localAI.warmUp() }, [ai.ready])
  const opts = () => ({ apps: d.phone.apps, now: new Date(), tasks: d.tasks, habits: d.habits, goals: d.goals })

  const send = async text => {
    const q = (text ?? input).trim()
    if (!q || busy) return
    setInput('')
    const found = classify(q, opts())
    if (!ai.ready || found.some(a => a.type === 'edit')) { // rule mode, or a change in words: the cards are the answer
      const sure = found.filter(a => !a.weak)
      setMsgs(m => [...m, { role: 'user', text: q, ts: Date.now(), actions: sure },
        ...(sure.length ? [] : [{ role: 'note', text: found.length ? `${NO_CHAT} The closest I can do:` : `${NO_CHAT} Until then I can add tasks, habits and goals, like “call mum tomorrow 6pm”.`, ts: Date.now(), actions: found }])].slice(-60))
      return
    }
    setBusy(true); setLive('')
    const history = msgs.filter(m => m.role !== 'note').slice(-6).map(m => ({ role: m.role, text: m.text }))
    setMsgs(m => [...m, { role: 'user', text: q, ts: Date.now() }])
    try {
      const out = await localAI.generate({ system: `${prompts.chat(d)}\n\n${ACTION_RULES}`, history, prompt: q, temperature: 0.7, session: session.current }, t => setLive(stripActions(t)))
      const seen = new Set(), actions = [...parseActions(out, opts()), ...found.filter(a => !a.weak)].filter(a => !seen.has(a.label.toLowerCase()) && seen.add(a.label.toLowerCase()))
      setMsgs(m => [...m, { role: 'model', text: stripActions(out) || (actions.length ? 'Here you go:' : '…'), ts: Date.now(), actions }].slice(-60))
    } catch (e) {
      session.current = `coach-${Date.now()}`
      setMsgs(m => [...m, { role: 'model', text: `Sorry, I couldn't answer that (${e?.message || 'error'}).`, ts: Date.now(), error: true }])
    }
    setLive(null); setBusy(false)
  }

  // add one or more actions of message i; Undo removes them again
  const mark = (i, ids) => setMsgs(m => m.map((x, k) => (k === i ? { ...x, added: { ...x.added, ...ids } } : x)))
  const add = (i, js) => {
    const msg = msgs[i], ids = {}, undo = [], said = {}
    for (const j of js) {
      const a = msg.actions[j]
      if (msg.added?.[j]) continue
      if (a.type === 'task') { const t = d.addTask(a.payload); ids[j] = t.id; undo.push(() => d.removeTask(t.id)) }
      else if (a.type === 'habit') {
        const h = d.addHabit(a.payload); ids[j] = h.id; undo.push(() => d.removeHabit(h.id))
        if (isNative && a.payload.remind) ensureReminderPermission().then(ok => ok || toast(tr("Notifications are off. Allow them in system settings to get reminders."), { icon: '🔕', ms: 4500 }))
      }
      else if (a.type === 'goal') { const g = d.addGoal(a.payload); ids[j] = g.id; undo.push(() => d.removeGoal(g.id)) }
      else if (a.type === 'edit') { // read the words again against today's data; never the card's old patch
        const fresh = freshEdit(a, opts()), u = fresh && run(fresh, { quiet: true })
        if (!fresh) toast(tr("Couldn't find {a_payload_target_title}. Nothing changed.", { a_payload_target_title: a.payload.target.title }), { icon: '🔍' })
        if (u) { ids[j] = true; said[j] = fresh.toast; undo.push(u) }
      }
    }
    const n = Object.keys(ids).length
    if (!n) return
    mark(i, ids); haptic(15)
    const [j0] = Object.keys(ids), first = msg.actions[j0]
    const what = n > 1 ? `${n} ${Object.keys(said).length ? 'done' : 'added'}` : said[j0] || `${KIND[first.type][1]} added`
    toast(what, { icon: '✅', action: { label: 'Undo', onClick: () => { undo.forEach(f => f()); mark(i, Object.fromEntries(Object.keys(ids).map(j => [j, null]))) } } })
  }
  const cards = (m, i) => m.actions?.length > 0 && (
    <div className={`coach-acts ${m.role === 'user' ? 'mine' : ''}`}>
      {m.actions.map((a, j) => <ActionCard key={j} a={a} added={!!m.added?.[j]} onAdd={() => add(i, [j])} />)}
      {m.actions.length > 1 && m.actions.some((a, j) => !m.added?.[j]) && <button type="button" className="ghost small-btn coach-act-all" onClick={() => add(i, m.actions.map((a, j) => j))}>{tr("Add all {m_actions_length}", { m_actions_length: m.actions.length })}</button>}
    </div>
  )

  const rule = !ai.ready
  return (
    <div className="coach">
      <div className="player-top coach-top">
        <button className="icon-btn glass" onClick={onClose} aria-label={tr("Close coach")}><Icon name="x" /></button>
        <div className="player-title"><span className="ai-orb sm"><Icon name="sparkle" size={14} /></span> {tr("{COACH_NAME} · your coach", { COACH_NAME })}</div>
        {msgs.length > 0 && !busy ? <button className="icon-btn glass" onClick={() => { setMsgs([]); session.current = `coach-${Date.now()}` }} aria-label={tr("Clear conversation")}><Icon name="trash" size={18} /></button> : <span style={{ width: 42 }} />}
      </div>
      {rule && (msgs.length === 0 || setupOpen || !localAI.available
        ? <div className="coach-setup card"><AISetup ai={ai} /></div>
        : <button type="button" className="coach-setup-bar" onClick={() => setSetupOpen(true)} aria-expanded="false"><Icon name="download" size={16} /> <span className="grow">{NO_CHAT}</span><span className="small muted">{tr("Set up")}</span></button>)}
      <div className="coach-log">
        {msgs.length === 0 && <div className="coach-hello">
          <span className="ai-orb lg"><Icon name="sparkle" size={36} /></span>
          <h2 className="serif">{tr("Hi")}{d.settings.name ? ` ${d.settings.name}` : ''}, I'm {COACH_NAME}.</h2>
          <p className="muted">{rule ? tr("Tell me what you want to do and I’ll set it up as a task, habit or goal.")
            : tr("I know your habits, focus, mood and plans from this app, and I run entirely on your phone. Ask me anything, or tell me what to add.")}</p>
        </div>}
        {msgs.map((m, i) => <Fragment key={i}>
          <div className={`bubble ${m.role === 'note' ? 'model note' : m.role} ${m.error ? 'err' : ''}`}>{m.text}</div>
          {cards(m, i)}
        </Fragment>)}
        {live != null && <div className="bubble model live">{live || <span className="typing"><i /><i /><i /></span>}</div>}
        {ai.loading && live === '' && <p className="muted small center">{tr("Waking up the coach… (first answer takes a few seconds)")}</p>}
        <div ref={end} />
      </div>
      {msgs.length === 0 && <div className="chips coach-starters">{(rule ? DO_STARTERS : STARTERS).map(s => <button type="button" key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>}
      <form className={`coach-input ${input.includes('\n') ? 'multi' : ''}`} onSubmit={e => { e.preventDefault(); send() }}>
        <textarea rows={Math.min(4, input.split('\n').length)} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
          placeholder={rule ? tr("Add a task, habit or goal") : tr("Message your coach")} aria-label={rule ? tr("Add a task, habit or goal") : tr("Message your coach")} maxLength={2000} />
        {busy ? <button type="button" className="icon-btn send" onClick={() => localAI.stop()} aria-label={tr("Stop")}><Icon name="pause" size={18} fill stroke={0} /></button>
          : <button className="icon-btn send" disabled={!input.trim()} aria-label={tr("Send")}><Icon name="chevron" size={20} stroke={2.6} /></button>}
      </form>
      <p className="coach-foot muted small">{rule ? tr("Private: everything stays on this phone.") : tr("Private and on-device. The coach can be wrong. It's not medical advice.")}</p>
    </div>
  )
}
