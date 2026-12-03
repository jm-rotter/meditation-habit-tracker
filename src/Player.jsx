import { useEffect, useMemo, useRef, useState } from 'react'
import { AMBIENTS, bell, cancelSpeech, setAmbientVolume, speak, startAmbient, stopAmbient, voiceAvailable } from './audio.js'
import { grad } from './ui.jsx'
import Icon from './Icon.jsx'

const WPS = 0.42 // estimated seconds of speech per word

function buildCues(script, totalSec) {
  const speech = script.reduce((s, [t]) => s + t.split(/\s+/).length * WPS, 0)
  const pauses = script.reduce((s, [, p]) => s + p, 0)
  const scale = Math.max(0.35, (totalSec - 3 - speech) / pauses)
  let t = 2
  return script.map(([text, p]) => { const cue = { t, text }; t += text.split(/\s+/).length * WPS + p * scale; return cue })
}

function breathState(steps, elapsed) {
  const cycle = steps.reduce((s, [, n]) => s + n, 0)
  let t = elapsed % cycle, i = 0
  while (t >= steps[i][1]) { t -= steps[i][1]; i++ }
  // 'Hold' keeps the size of the preceding inhale/exhale
  let j = i
  while (steps[j][0] === 'Hold') j = (j - 1 + steps.length) % steps.length
  const level = steps[j][0] === 'Breathe in' ? 1 : 0.55
  return { i, label: steps[i][0], level, dur: steps[i][0] === 'Hold' ? 0.3 : steps[i][1], left: Math.ceil(steps[i][1] - t) }
}

export default function Player({ item, minutes, ambient: ambient0, voice: voice0, settings, onEnd }) {
  const total = minutes * 60
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [ambient, setAmbient] = useState(ambient0)
  const [voice, setVoice] = useState(voice0)
  const [showMix, setShowMix] = useState(false)
  const last = useRef(0)
  const finished = useRef(false)

  const cues = useMemo(() => (item.kind === 'guided' ? buildCues(item.script, total) : []), [item, total])
  const cueIdx = cues.findLastIndex(c => c.t <= elapsed)

  // clock
  useEffect(() => {
    if (!playing) return
    last.current = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const d = (now - last.current) / 1000; last.current = now
      setElapsed(e => e + d)
    }, 200)
    return () => clearInterval(id)
  }, [playing])

  // start / cleanup
  useEffect(() => {
    if (settings.bell) bell(0.9)
    let lock
    navigator.wakeLock?.request('screen').then(l => (lock = l)).catch(() => {})
    return () => { stopAmbient(1); cancelSpeech(); lock?.release?.() }
  }, [settings.bell])

  useEffect(() => { if (playing) startAmbient(ambient, settings.ambientVolume); else stopAmbient(0.6) }, [ambient, playing, settings.ambientVolume])
  useEffect(() => { setAmbientVolume(settings.ambientVolume) }, [settings.ambientVolume])

  // speak cues
  useEffect(() => {
    if (!playing || cueIdx < 0) return
    if (voice) speak(cues[cueIdx].text, settings.voiceRate)
  }, [cueIdx]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing || !voice) cancelSpeech() }, [playing, voice])

  // breathing cue haptics
  const breath = item.kind === 'breath' ? breathState(item.steps, elapsed) : null
  const phaseId = breath?.i
  useEffect(() => { if (breath && playing) navigator.vibrate?.(30) }, [phaseId]) // eslint-disable-line react-hooks/exhaustive-deps

  // finish
  useEffect(() => {
    if (elapsed >= total && !finished.current) {
      finished.current = true
      if (settings.bell) bell(1)
      onEnd({ minutes, completed: true })
    }
  }, [elapsed, total, minutes, onEnd, settings.bell])

  const end = () => onEnd(elapsed >= 60 ? { minutes: Math.max(1, Math.round(elapsed / 60)), completed: false } : null)
  const left = Math.max(0, Math.ceil(total - elapsed))
  const caption = item.kind === 'guided' ? (cueIdx >= 0 ? cues[cueIdx].text : 'Settling in…')
    : item.kind === 'breath' ? breath.label : 'Just be'
  const orbScale = breath ? breath.level : 0.8

  return (
    <div className="player" style={{ background: grad(item.hue) }}>
      <div className="player-top">
        <button className="icon-btn glass" onClick={end} aria-label="End session"><Icon name="x" /></button>
        <div className="player-title">{item.title}</div>
        <button className="icon-btn glass" onClick={() => setShowMix(m => !m)} aria-label="Sound options"><Icon name="vol" /></button>
      </div>

      {showMix && (
        <div className="mix glass">
          <div className="mix-row">
            {Object.entries(AMBIENTS).map(([k, a]) => (
              <button key={k} className={`chip ${ambient === k ? 'on' : ''}`} onClick={() => setAmbient(k)}>{a.icon} {a.label}</button>
            ))}
          </div>
          {item.kind === 'guided' && voiceAvailable() && (
            <label className="mix-voice"><input type="checkbox" checked={voice} onChange={e => setVoice(e.target.checked)} /> Spoken guidance</label>
          )}
        </div>
      )}

      <div className="stage">
        <div className={`orb-lg ${breath ? '' : 'idle'} ${playing ? '' : 'paused'}`}
          style={breath ? { transform: `scale(${orbScale})`, transition: `transform ${breath.dur}s ${breath.label === 'Hold' ? 'linear' : 'ease-in-out'}` } : undefined}>
          <span className="ring r1" /><span className="ring r2" /><span className="core" />
          {breath && <span className="orb-count">{breath.label === 'Hold' ? '' : breath.left}</span>}
        </div>
      </div>

      <div className="caption" key={item.kind === 'guided' ? cueIdx : breath?.i} aria-live="polite">{caption}</div>

      <div className="player-bottom">
        <div className="progress"><i style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} /></div>
        <div className="time">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
        <button className="play-btn" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause' : 'Resume'}>
          <Icon name={playing ? 'pause' : 'play'} size={30} fill stroke={0} />
        </button>
      </div>
    </div>
  )
}
