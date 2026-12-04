import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { AMBIENTS, MIXES, bell, startLayer, stopAllLayers } from './audio.js'
import { dayKey, lastDays, parseKey, streakOf } from './store.js'
import { fmtSpan } from './timelog.js'
import { blocker as nativeBlocker, isNative, keepAwake } from './native.js'
import { Chips, Ring, Segmented, Toggle } from './ui.jsx'
import { haptic, useBack, useUX } from './ux.jsx'
import Icon from './Icon.jsx'

const PRESETS = [[25, 5], [50, 10], [90, 15]]
const SOUNDS = [['none', '🔇 Silence'], ['mix:deep', '🎧 Deep focus'], ['rain', '🌧️ Rain'], ['stream', '💧 Stream'], ['brown', '🌑 Brown noise'], ['mix:cabin', '🏡 Rainy cabin']]

function playSound(id, vol) {
  stopAllLayers(0.5)
  if (id === 'none') return
  if (id.startsWith('mix:')) { const m = MIXES.find(x => x.id === id.slice(4)); Object.entries(m.layers).forEach(([k, v]) => startLayer(k, v * vol * 1.4)) }
  else if (AMBIENTS[id]) startLayer(id, vol)
}

/** Full-screen Pomodoro runner */
export function FocusRunner({ config, onClose }) {
  const { addFocus, addBlock, settings, blocker } = useData()
  const { toast } = useUX()
  const [phase, setPhase] = useState('focus') // focus | break | done
  const [round, setRound] = useState(1)
  const [left, setLeft] = useState(config.focus * 60)
  const [paused, setPaused] = useState(false)
  const startedAt = useRef(Date.now())
  const elapsedFocus = useRef(0)
  const early = useRef(false)
  const total = (phase === 'focus' ? config.focus : config.brk) * 60

  useEffect(() => {
    keepAwake(true)
    playSound(config.sound, settings.ambientVolume)
    if (isNative && config.block && blocker.enabled) nativeBlocker.setFocusUntil(Date.now() + config.focus * 60000)
    return () => { stopAllLayers(1); keepAwake(false); if (isNative) nativeBlocker.setFocusUntil(0) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (paused || phase === 'done') return
    const id = setInterval(() => {
      setLeft(l => l - 1)
      if (phase === 'focus') elapsedFocus.current += 1
    }, 1000)
    return () => clearInterval(id)
  }, [paused, phase])

  const logFocus = (minutes, completed) => {
    if (minutes < 1) return
    addFocus({ minutes, taskId: config.taskId || null, label: config.label, completed })
    const end = Date.now()
    addBlock({ cat: 'Work / Study', start: end - minutes * 60000, end, note: `Focus: ${config.label}` })
  }

  useEffect(() => {
    if (left > 0) return
    bell(0.8); haptic(200)
    if (phase === 'focus') {
      // a round ended with "Finish round" only counts the minutes actually focused
      if (early.current) logFocus(Math.floor(elapsedFocus.current / 60), false); else logFocus(config.focus, true)
      early.current = false
      elapsedFocus.current = 0
      toast(`Focus round ${round} complete`, { icon: '🎯' })
      if (isNative) nativeBlocker.setFocusUntil(0)
      setPhase('break'); setLeft(config.brk * 60)
      stopAllLayers(2)
    } else {
      setRound(r => r + 1); setPhase('focus'); setLeft(config.focus * 60); startedAt.current = Date.now()
      playSound(config.sound, settings.ambientVolume)
      if (isNative && config.block && blocker.enabled) nativeBlocker.setFocusUntil(Date.now() + config.focus * 60000)
    }
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  const end = () => {
    if (phase === 'focus') logFocus(Math.floor(elapsedFocus.current / 60), false)
    onClose()
  }
  useBack(true, end)
  const mm = Math.floor(Math.max(0, left) / 60), ss = Math.max(0, left) % 60

  return (
    <div className={`focus-run ${phase}`}>
      <div className="player-top">
        <button className="icon-btn glass" onClick={end} aria-label="End focus"><Icon name="x" /></button>
        <div className="player-title">{phase === 'focus' ? `Focus · round ${round}` : 'Break'}</div>
        <span style={{ width: 42 }} />
      </div>
      <div className="stage">
        <Ring value={1 - left / total} size={280} stroke={14}>
          <div className="focus-time">{mm}:{String(ss).padStart(2, '0')}</div>
          <div className="focus-label">{phase === 'focus' ? config.label : 'Stretch, breathe, look away from screens'}</div>
        </Ring>
      </div>
      {phase === 'focus' && config.block && blocker.enabled && isNative && <p className="focus-note">🛡️ Distracting apps are blocked until this round ends</p>}
      <div className="focus-controls">
        <button className="ghost glass-btn" onClick={() => { if (phase === 'focus') early.current = true; setLeft(0) }}>{phase === 'focus' ? 'Finish round' : 'Skip break'}</button>
        <button className="play-btn" onClick={() => setPaused(p => !p)} aria-label={paused ? 'Resume' : 'Pause'}><Icon name={paused ? 'play' : 'pause'} size={30} fill stroke={0} /></button>
        <button className="ghost glass-btn" onClick={end}>Done</button>
      </div>
    </div>
  )
}

export default function Focus({ startFocus }) {
  const { tasks, focus, focusByDay, settings, updateSettings, blocker } = useData()
  const [preset, setPreset] = useState(PRESETS.findIndex(p => p[0] === settings.focusLen) >= 0 ? PRESETS.findIndex(p => p[0] === settings.focusLen) : 0)
  const [custom, setCustom] = useState(settings.focusLen)
  const [taskId, setTaskId] = useState('')
  const [sound, setSound] = useState('mix:deep')
  const [block, setBlock] = useState(settings.focusBlock)
  const open = tasks.filter(t => !t.done).sort((a, b) => ['do', 'plan', 'delegate', 'drop'].indexOf(quadrantOf(a)) - ['do', 'plan', 'delegate', 'drop'].indexOf(quadrantOf(b)))
  const [fLen, bLen] = preset === 3 ? [custom, Math.max(3, Math.round(custom / 5))] : PRESETS[preset]
  const week = lastDays(7)
  const maxDay = Math.max(25, ...week.map(k => focusByDay[k] || 0))
  const today = focusByDay[dayKey()] || 0
  const streak = streakOf(k => (focusByDay[k] || 0) >= 25)
  const perTask = useMemo(() => {
    const m = {}
    focus.forEach(f => { const k = f.label || 'Untitled'; m[k] = (m[k] || 0) + f.minutes })
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [focus])
  const label = taskId ? tasks.find(t => t.id === taskId)?.title : 'Deep work'

  return (
    <div>
      <div className="card focus-setup">
        <Segmented options={[0, 1, 2, 3]} value={preset} onChange={setPreset} render={i => (i === 3 ? 'Custom' : `${PRESETS[i][0]}/${PRESETS[i][1]}`)} />
        {preset === 3 && <label className="field">Focus length: <b>{custom} min</b><input type="range" min="5" max="120" step="5" value={custom} onChange={e => setCustom(+e.target.value)} /></label>}
        <div className="focus-preview"><b>{fLen}</b><span>min focus</span><i>·</i><b>{bLen}</b><span>min break</span></div>
        <label className="field">What are you working on?
          <select value={taskId} onChange={e => setTaskId(e.target.value)}>
            <option value="">Deep work (no task)</option>
            {open.map(t => <option key={t.id} value={t.id}>{({ do: '🔴', plan: '🟢', delegate: '🟡', drop: '⚪' })[quadrantOf(t)]} {t.title}</option>)}
          </select>
        </label>
        <h3 className="label">Sound</h3>
        <Chips options={SOUNDS.map(s => s[0])} value={sound} onChange={setSound} render={id => SOUNDS.find(s => s[0] === id)[1]} />
        {isNative && (
          <div className="row-between"><div><strong>Block distracting apps</strong><div className="muted small">{blocker.enabled ? `${blocker.apps.length} apps from your app blocker` : 'Set up the app blocker in Settings first'}</div></div>
            <Toggle on={block && blocker.enabled} onChange={v => { setBlock(v); updateSettings({ focusBlock: v }) }} label="Block apps" /></div>
        )}
        <button className="primary big" onClick={() => { updateSettings({ focusLen: fLen }); startFocus({ focus: fLen, brk: bLen, taskId, label, sound, block }) }}><Icon name="play" size={18} fill stroke={0} /> Start focus</button>
      </div>

      <h2 className="section">Focus stats</h2>
      <div className="stats">
        <div className="card stat-tile"><Icon name="clock" /><b>{fmtSpan(today * 60000)}</b><span>today</span></div>
        <div className="card stat-tile"><Icon name="flame" fill /><b>{streak}</b><span>day streak (25m+)</span></div>
      </div>
      <div className="card" style={{ marginTop: '.7rem' }}>
        <div className="bars" style={{ height: 120 }}>
          {week.map(k => { const m = focusByDay[k] || 0; return <div key={k} className="bar-col"><span className="bar-val">{m ? Math.round(m) : ''}</span><div className="bar-track"><i className={m >= 25 ? 'hit' : ''} style={{ height: `${(m / maxDay) * 100}%` }} /></div><small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small></div> })}
        </div>
        <p className="muted small">Minutes of focus per day</p>
      </div>
      {perTask.length > 0 && <><h2 className="section">Where your focus went</h2>
        <div className="card list-card">{perTask.map(([n, m]) => <div key={n} className="row-item"><span className="grow">{n}</span><b>{fmtSpan(m * 60000)}</b></div>)}</div></>}
    </div>
  )
}
