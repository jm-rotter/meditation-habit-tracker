import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { AMBIENTS, MIXES, bell, startLayer, stopAllLayers } from './audio.js'
import { fmtSpan } from './timelog.js'
import { blocker as nativeBlocker, focusTimer, isNative } from './native.js'
import { Chips, Ring, Segmented, Sheet } from './ui.jsx'
import { haptic, useBack, useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { useTaskOps } from './taskHooks.js'
import { keyOf } from './taskDates.js'
import { toggleSub, upNext } from './focusPick.js'
import { lastDays, minutesIn } from './focusLog.js'
import FocusLogSheet from './FocusLog.jsx'
import { planLoad } from './planLoad.js'
import { focusHint } from './focusHint.js'
import { peakLabel, peakWindow } from './focusPeak.js'
import { parkedTitle, presetIndexFor, sessionSummary } from './focusSession.js'
import FocusRecap from './FocusRecap.jsx'
import { tr } from './i18n.js'

const PRESETS = [[25, 5], [50, 10], [90, 15]]
const SOUNDS = [['none', '🔇 Silence'], ['mix:deep', '🎧 Deep focus'], ['rain', '🌧️ Rain'], ['brown', '🌑 Brown noise']]

function playSound(id, vol) {
  stopAllLayers(0.5)
  if (id === 'none') return
  if (id.startsWith('mix:')) { const m = MIXES.find(x => x.id === id.slice(4)); Object.entries(m.layers).forEach(([k, v]) => startLayer(k, v * vol * 1.4)) }
  else if (AMBIENTS[id]) startLayer(id, vol)
}

const RUN_KEY = 'ch.focusrun'
/** a focus session that was running when the app was closed or killed (so it can resume) */
export function loadFocusRun() {
  try {
    const r = JSON.parse(localStorage.getItem(RUN_KEY))
    return r && r.config && Date.now() - r.saved < 12 * 3600000 ? r : null
  } catch { return null }
}

/**
 * Full-screen Pomodoro runner. Time is computed from a stored end time, so it stays correct when
 * the screen is off or the app is in the background; on Android an exact alarm rings at the end
 * of each round and a lock-screen countdown shows the time left.
 */
export function FocusRunner({ config, resume, onClose }) {
  const { addFocus, addTask, settings, blocker, tasks, focus, updateTask } = useData()
  const { toast } = useUX()
  const taskOps = useTaskOps()
  const task = config.taskId ? tasks.find(t => t.id === config.taskId) : null
  const [taskDone, setTaskDone] = useState(false)
  const [st, setSt] = useState(() => resume
    ? { phase: resume.phase, round: resume.round, endAt: resume.endAt, pausedLeft: resume.pausedLeft ?? null }
    : { phase: 'focus', round: 1, endAt: Date.now() + config.focus * 60000, pausedLeft: null })
  const [parked, setParked] = useState(() => resume?.parked ?? [])
  const [startedAt] = useState(() => resume?.startedAt ?? Date.now())
  const [parking, setParking] = useState(false)
  const [thought, setThought] = useState('')
  const [recap, setRecap] = useState(null)
  const [now, setNow] = useState(Date.now())
  const handled = useRef('')
  const blocking = isNative && blocker.enabled // set up the app blocker once and focus always uses it
  const paused = st.pausedLeft != null
  const left = st.phase === 'ready' ? 0 : paused ? st.pausedLeft : Math.max(0, Math.ceil((st.endAt - now) / 1000))
  const total = (st.phase === 'break' ? config.brk : config.focus) * 60

  // clock: tick while visible, and re-sync immediately when the app comes back
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    const v = () => setNow(Date.now())
    document.addEventListener('visibilitychange', v)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', v) }
  }, [])

  // persist so the session survives the app being closed; mirror state to the native alarm + blocker
  useEffect(() => {
    if (recap) return
    localStorage.setItem(RUN_KEY, JSON.stringify({ config: { ...config, _resume: undefined }, ...st, parked, startedAt, saved: Date.now() }))
    const running = (st.phase === 'focus' || st.phase === 'break') && !paused
    if (running) focusTimer.schedule({ endAt: st.endAt, phase: st.phase, label: config.label || 'Focus', round: st.round, breakMin: st.phase === 'focus' ? config.brk : 0 })
    else focusTimer.cancel()
    if (isNative) nativeBlocker.setFocusUntil(blocking && running && st.phase === 'focus' ? st.endAt : 0)
  }, [st, parked]) // eslint-disable-line react-hooks/exhaustive-deps

  // sound; on the web the tab must stay awake for the bell, on Android the alarm rings with the screen off
  useEffect(() => {
    if (st.phase === 'focus' && !paused && !recap) playSound(config.sound, settings.ambientVolume); else stopAllLayers(1.5)
  }, [st.phase, paused, st.round, recap]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (isNative) return; let lock; navigator.wakeLock?.request('screen').then(l => (lock = l)).catch(() => {}); return () => lock?.release?.() }, [])
  useEffect(() => () => stopAllLayers(1), [])

  const logFocus = (seconds, completed, end = Date.now()) => {
    const minutes = Math.floor(seconds / 60)
    if (minutes < 1) return null
    const entry = { minutes, taskId: config.taskId || null, label: config.label, completed, ts: end }
    addFocus(entry)
    return entry
  }
  const chime = endAt => { if (Date.now() - endAt < 5000 && document.visibilityState === 'visible') { bell(0.8); haptic(200) } }

  // phase changes when time runs out; also catches up on anything that ended while away
  useEffect(() => {
    if (recap || paused || st.phase === 'ready' || now < st.endAt) return
    const key = `${st.round}:${st.phase}:${st.endAt}`
    if (handled.current === key) return // never handle (and log) the same ending twice
    handled.current = key
    if (st.phase === 'focus') {
      logFocus(config.focus * 60, true, st.endAt)
      chime(st.endAt)
      toast(tr("Focus round {st_round} complete", { st_round: st.round }), { icon: '🎯' })
      setSt(s => (config.brk > 0 ? { ...s, phase: 'break', endAt: s.endAt + config.brk * 60000 } : { ...s, phase: 'ready' }))
    } else {
      chime(st.endAt)
      setSt(s => ({ ...s, phase: 'ready' }))
    }
  }, [now, st, paused, recap]) // eslint-disable-line react-hooks/exhaustive-deps

  const startRound = () => setSt(s => ({ phase: 'focus', round: s.round + 1, endAt: Date.now() + config.focus * 60000, pausedLeft: null }))
  const finishEarly = () => {
    if (st.phase === 'focus') {
      logFocus(config.focus * 60 - left, false)
      toast(tr("Focus round {st_round} complete", { st_round: st.round }), { icon: '🎯' })
      setSt(s => (config.brk > 0 ? { ...s, phase: 'break', endAt: Date.now() + config.brk * 60000, pausedLeft: null } : { ...s, phase: 'ready', pausedLeft: null }))
    } else startRound()
  }
  const togglePause = () => setSt(s => (s.pausedLeft != null
    ? { ...s, pausedLeft: null, endAt: Date.now() + s.pausedLeft * 1000 }
    : { ...s, pausedLeft: left }))
  const end = () => {
    const entry = st.phase === 'focus' ? logFocus(config.focus * 60 - left, false) : null
    localStorage.removeItem(RUN_KEY)
    focusTimer.cancel()
    if (isNative) nativeBlocker.setFocusUntil(0)
    const sum = sessionSummary({ focus: entry ? [...focus, { ...entry, ts: Date.now() }] : focus, startedAt, taskId: config.taskId || '' })
    if (sum.minutes < 1 && !parked.length) onClose(); else setRecap(sum)
  }
  useBack(true, recap ? onClose : end)
  const park = e => {
    e.preventDefault()
    const title = parkedTitle(thought)
    if (!title) return
    const t = addTask({ title, notes: `Parked during focus: ${config.label}`, urgent: false, important: false, due: null })
    setParked(p => [...p, t.id]); setThought(''); setParking(false); haptic(10)
    toast(tr("Parked: {v1}", { v1: title.length > 28 ? title.slice(0, 27) + '…' : title }), { icon: '📌' })
  }
  const mm = Math.floor(left / 60), ss = left % 60
  const ready = st.phase === 'ready'

  if (recap) return <FocusRecap summary={recap} task={task} parked={parked} onClose={onClose} />
  return (
    <div className={`focus-run ${st.phase === 'focus' ? 'focus' : 'break'}`}>
      <div className="player-top">
        <button className="icon-btn glass" onClick={end} aria-label={tr("End focus")}><Icon name="x" /></button>
        <div className="player-title">{st.phase === 'focus' ? tr("Focus · round {st_round}", { st_round: st.round }) : ready ? tr("Ready when you are") : tr("Break")}</div>
        <span style={{ width: 42 }} />
      </div>
      <div className="stage">
        <Ring value={ready ? 1 : 1 - left / total} size={280} stroke={14}>
          <div className="focus-time">{ready ? '✓' : `${mm}:${String(ss).padStart(2, '0')}`}</div>
          <div className="focus-label">{st.phase === 'focus' ? config.label : ready ? tr("{st_round} round{v1} done", { st_round: st.round, v1: st.round > 1 ? 's' : '' }) : tr("Stretch, breathe, look away from screens")}</div>
        </Ring>
      </div>
      {task?.subtasks?.length > 0 && <Steps task={task} onToggle={id => updateTask(task.id, { subtasks: toggleSub(task.subtasks, id) })} />}
      {st.phase === 'focus' && blocking && <p className="focus-note">{tr("🛡️ Distracting apps are blocked until this round ends")}</p>}
      {st.phase === 'focus' && isNative && !paused && <p className="focus-note">{tr("📵 You can lock your phone and put it away. It will ring when the round ends.")}</p>}
      {paused && <p className="focus-note">{tr("Paused")}</p>}
      {st.phase !== 'focus' && task && (taskDone
        ? <p className="focus-note">{tr("✅ “{task_title}” is done", { task_title: task.title })}{task.repeat ? tr(" for now; it’s back on its next date") : ''}</p>
        : !task.done && <button className="ghost glass-btn focus-done-task" onClick={() => { taskOps.complete(task); setTaskDone(true) }}><Icon name="check" size={16} stroke={3} /> {tr("Mark “")}{task.title.length > 30 ? task.title.slice(0, 29) + '…' : task.title}{tr("” done")}</button>)}
      {!ready && (parking
        ? <form className="park-form" onSubmit={park}>
          <input autoFocus value={thought} onChange={e => setThought(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setParking(false); setThought('') } }} maxLength={200} placeholder={tr("What came to mind?")} aria-label={tr("Thought to park")} />
          <button type="submit" className="ghost glass-btn">{tr("Park")}</button>
        </form>
        : <button type="button" className="ghost glass-btn park-btn" onClick={() => setParking(true)}><Icon name="plus" size={16} stroke={3} /> {tr("Park a thought")}</button>)}
      {parked.length > 0 && <p className="focus-note park-count" aria-live="polite">{tr("{parked_length} parked", { parked_length: parked.length })}</p>}
      <div className="focus-controls">
        {ready
          ? <button className="primary big" onClick={startRound}><Icon name="play" size={18} fill stroke={0} /> {tr("Start round {v1}", { v1: st.round + 1 })}</button>
          : <>
            <button className="ghost glass-btn" onClick={finishEarly}>{st.phase === 'focus' ? tr("Finish round") : tr("Skip break")}</button>
            <button className="play-btn" onClick={togglePause} aria-label={paused ? tr("Resume") : tr("Pause")}><Icon name={paused ? 'play' : 'pause'} size={30} fill stroke={0} /></button>
          </>}
        <button className="ghost glass-btn" onClick={end}>{tr("Done")}</button>
      </div>
    </div>
  )
}

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** the task's steps under the ring, tickable during focus and break (saved right away) */
function Steps({ task, onToggle }) {
  const subs = task.subtasks, done = subs.filter(s => s.done).length
  return (
    <div className="focus-note" style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
      <div style={{ marginBottom: '.35rem' }} aria-live="polite">{tr("Steps · {done}/{subs_length}", { done, subs_length: subs.length })}</div>
      <div className="chips wrap" role="group" aria-label={tr("Steps for {task_title}", { task_title: task.title })} style={{ justifyContent: 'center', padding: 0 }}>
        {subs.map(s => (
          <button key={s.id} type="button" className="chip small-chip glass-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem', minHeight: 40 }}
            onClick={() => { haptic(10); onToggle(s.id) }} aria-pressed={!!s.done} aria-label={tr("{v1} step: {s_title}", { v1: s.done ? 'Untick' : 'Tick', s_title: s.title })}>
            {s.done && <Icon name="check" size={12} stroke={3} />}{s.done ? <s>{clip(s.title, 28)}</s> : clip(s.title, 28)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** "Today: 2 of 5 planned rounds" with a thin bar (only when today has planned rounds) */
function PlanProgress({ load }) {
  if (!load.rounds) return null
  const { doneRounds: x, rounds: y } = load
  return (
    <div className="plan-progress">
      <div className="row-between muted small"><span id="plan-progress-l">{tr("Today: {x} of {y} planned round", { x, y })}{y === 1 ? '' : 's'}</span>
        {load.leftRounds > 0 && <span>{tr("~{v1} to go", { v1: fmtSpan(load.leftMin * 60000) })}</span>}</div>
      <div className="plan-bar" role="progressbar" aria-labelledby="plan-progress-l" aria-valuemin={0} aria-valuemax={y} aria-valuenow={x}>
        <i style={{ width: `${Math.min(100, (x / y) * 100)}%` }} />
      </div>
    </div>
  )
}

/** one row of the "What are you working on?" picker */
function PickRow({ on, onPick, title, sub, q, popup }) {
  return (
    <button type="button" className="plan-row" aria-pressed={on} aria-haspopup={popup ? 'dialog' : undefined} onClick={onPick}>
      {/* radio-style dot, not the filled check used for done/planned tasks elsewhere */}
      <span className={`plan-tog q-${q}`}>{on && <i style={{ width: 10, height: 10, borderRadius: '50%', background: 'currentColor' }} />}</span>
      <span className="grow">{title}{sub && <span className="muted small block">{sub}</span>}</span>
    </button>
  )
}

export default function Focus({ startFocus, onTasks }) {
  const { tasks, focus, settings, updateSettings, phone } = useData()
  const tk = keyOf()
  const { cont, picks } = useMemo(() => upNext(tasks, focus, tk, 3), [tasks, focus, tk])
  const [peakWhy, setPeakWhy] = useState(false)
  const [preset, setPreset] = useState(() => presetIndexFor(settings.focusLen, PRESETS))
  const [custom, setCustom] = useState(settings.focusLen || 25)
  const [taskId, setTaskId] = useState(() => (cont || picks[0])?.id || '') // the likeliest task is already picked: Start is one tap
  const [listOpen, setListOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [sound, setSound] = useState('mix:deep')
  const shown = new Set([cont, ...picks].filter(Boolean).map(t => t.id))
  const open = tasks.filter(t => !t.done)
  const hint = focusHint({ picks: [cont, ...picks].filter(Boolean), openTasks: open })
  const byDue = [...open].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
  const stepsOf = t => (t.subtasks?.length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length} steps` : '')
  const whenOf = t => (t.due && t.due < tk ? 'Overdue' : t.due === tk ? 'Due today' : t.today && t.today <= tk ? 'Planned today' : '')
  const subOf = (...parts) => parts.filter(Boolean).join(' · ')
  const [fLen, bLen] = preset === 3 ? [custom, Math.max(3, Math.round(custom / 5))] : PRESETS[preset]
  const week = useMemo(() => minutesIn(focus, lastDays(tk, 7)), [focus, tk])
  // the length on screen (fLen), not the saved one: settings.focusLen only changes when Start is pressed
  const load = useMemo(() => planLoad({ tasks, focus, today: tk, focusLen: fLen, now: Date.now() }), [tasks, focus, tk, fLen])
  const picked = taskId ? tasks.find(t => t.id === taskId && !t.done) : null
  const other = picked && !shown.has(picked.id) ? picked : null // chosen from the full list
  const label = picked ? picked.title : 'Deep work'
  const peak = useMemo(() => peakWindow(focus, phone.days, tk), [focus, phone.days, tk])

  return (
    <div className="card focus-setup">
      <Segmented options={[0, 1, 2, 3]} value={preset} onChange={setPreset} render={i => (i === 3 ? 'Custom' : `${PRESETS[i][0]}/${PRESETS[i][1]}`)} />
      {preset === 3 && <label className="field">{tr("Focus length:")} <b>{tr("{custom} min", { custom })}</b><input type="range" min="5" max="120" step="5" value={custom} onChange={e => setCustom(+e.target.value)} /></label>}
      <div className="focus-preview"><b>{fLen}</b><span>{tr("min focus")}</span><i>·</i><b>{bLen}</b><span>{tr("min break")}</span></div>
      {peak && <button type="button" className="muted small peak-line" aria-expanded={peakWhy} onClick={() => setPeakWhy(v => !v)}>
        {peakWhy ? tr("Based on your last 4 weeks of focus, lowered by hours you spent on your phone") : tr("You focus best {v1}", { v1: peakLabel(peak) })}</button>}
      <h3 className="label" id="focus-pick">{tr("What are you working on?")}</h3>
      <div className="plan-list" role="group" aria-labelledby="focus-pick">
        {cont && <PickRow on={picked?.id === cont.id} onPick={() => setTaskId(cont.id)} q={quadrantOf(cont)} title={tr("Continue: {cont_title}", { cont_title: cont.title })} sub={subOf('Last focus', stepsOf(cont))} />}
        {picks.map(t => <PickRow key={t.id} on={picked?.id === t.id} onPick={() => setTaskId(t.id)} q={quadrantOf(t)} title={t.title} sub={subOf(whenOf(t), stepsOf(t))} />)}
        <PickRow on={!picked} onPick={() => setTaskId('')} q="drop" title={tr("Deep work · no task")} />
        {open.length > shown.size && <PickRow on={!!other} popup onPick={() => setListOpen(true)} q={other ? quadrantOf(other) : 'drop'} title={other ? other.title : tr("Other task")} sub={other ? 'Other task · tap to change' : ''} />}
      </div>
      <PlanProgress load={load} />
      {hint?.kind === 'add' && <p className="muted small">{tr("No tasks yet.")} <button type="button" className="link-btn" onClick={onTasks}>{tr("Add one")}</button></p>}
      {listOpen && <Sheet title={tr("Pick a task")} onClose={() => setListOpen(false)}>
        <div className="plan-list">{byDue.map(t => <PickRow key={t.id} on={picked?.id === t.id} onPick={() => { setTaskId(t.id); setListOpen(false) }} q={quadrantOf(t)} title={t.title} sub={subOf(t.due && t.due < tk ? 'Overdue' : t.due ? `Due ${t.due}` : '', stepsOf(t))} />)}</div>
      </Sheet>}
      <div className="focus-sound" role="group" aria-label={tr("Sound")}><Chips options={SOUNDS.map(s => s[0])} value={sound} onChange={setSound} render={id => SOUNDS.find(s => s[0] === id)[1]} /></div>
      <button className="primary big" style={{ minWidth: 0 }} onClick={async () => { updateSettings({ focusLen: fLen }); if (isNative) await focusTimer.ensurePermission(); startFocus({ focus: fLen, brk: bLen, taskId: picked ? picked.id : '', label, sound }) }}><span style={{ display: 'inline-flex', flex: 'none' }}><Icon name="play" size={18} fill stroke={0} /></span> <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{picked ? tr("Start: {picked_title}", { picked_title: picked.title }) : tr("Start focus")}</span></button>
      <button type="button" className="link-btn focus-log-line" aria-haspopup="dialog" onClick={() => setLogOpen(true)}>{tr("Last 7 days ·")} {week ? fmtSpan(week * 60000) : tr("no focus yet")}</button>
      {logOpen && <FocusLogSheet onClose={() => setLogOpen(false)} />}
    </div>
  )
}
