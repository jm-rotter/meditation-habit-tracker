import { useEffect, useRef, useState } from 'react'
import { useStored, dayKey } from './storage.js'

// Guided breathing patterns: [label, seconds]
const PATTERNS = {
  'Calm (4-6)': [['Breathe in', 4], ['Breathe out', 6]],
  'Box (4-4-4-4)': [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]],
  'Relax (4-7-8)': [['Breathe in', 4], ['Hold', 7], ['Breathe out', 8]],
}

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.frequency.value = 528
    gain.gain.setValueAtTime(0.2, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.5)
    osc.connect(gain).connect(ctx.destination)
    osc.start(); osc.stop(ctx.currentTime + 2.5)
  } catch { /* audio not available */ }
}

export default function Meditate() {
  const [pattern, setPattern] = useState('Calm (4-6)')
  const [minutes, setMinutes] = useState(5)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [log, setLog] = useStored('sessions', {})
  const wakeLock = useRef(null)

  const total = minutes * 60
  const steps = PATTERNS[pattern]
  const cycle = steps.reduce((s, [, n]) => s + n, 0)

  // current phase from elapsed time
  let t = elapsed % cycle, phase = steps[0], phaseT = 0
  for (const s of steps) { if (t < s[1]) { phase = s; phaseT = t; break } t -= s[1] }
  const inhale = phase[0] === 'Breathe in', exhale = phase[0] === 'Breathe out'
  const progress = phaseT / phase[1]
  const scale = inhale ? 0.6 + 0.4 * progress : exhale ? 1 - 0.4 * progress : phase === steps[1] && steps.length === 4 ? 1 : steps.length === 3 && phase[0] === 'Hold' ? 1 : 0.6

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    if (running && elapsed >= total) {
      setRunning(false); chime()
      setLog(l => ({ ...l, [dayKey()]: (l[dayKey()] || 0) + minutes }))
    }
  }, [elapsed, running, total, minutes, setLog])

  // keep screen awake during a session
  useEffect(() => {
    if (running && 'wakeLock' in navigator) {
      navigator.wakeLock.request('screen').then(l => (wakeLock.current = l)).catch(() => {})
    }
    return () => { wakeLock.current?.release?.(); wakeLock.current = null }
  }, [running])

  const start = () => { setElapsed(0); setRunning(true) }
  const left = Math.max(0, total - elapsed)
  const today = log[dayKey()] || 0

  return (
    <section className="meditate">
      <h1>Meditate</h1>
      <div className="orb-wrap">
        <div className="orb" style={{ transform: `scale(${running ? scale : 0.6})` }} />
        <div className="orb-text">
          {running ? <><div className="phase">{phase[0]}</div><div className="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div></> : <div className="phase">Ready</div>}
        </div>
      </div>
      {!running && (
        <div className="controls">
          <label>Style
            <select value={pattern} onChange={e => setPattern(e.target.value)}>
              {Object.keys(PATTERNS).map(p => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Minutes
            <select value={minutes} onChange={e => setMinutes(+e.target.value)}>
              {[1, 3, 5, 10, 15, 20].map(m => <option key={m}>{m}</option>)}
            </select>
          </label>
        </div>
      )}
      <button className="primary" onClick={running ? () => setRunning(false) : start}>{running ? 'Stop' : 'Begin'}</button>
      <p className="muted">Today: {today} min meditated</p>
    </section>
  )
}
