import { useEffect, useMemo, useRef, useState } from 'react'
import { AMBIENTS, VOICES, bell, clipFor, loadVoices, pauseClip, playClip, preloadClips, resumeClip, setAmbientVolume, startAmbient, stopAmbient, stopClip } from './audio.js'
import { keepAwake } from './native.js'
import { useBack } from './ux.jsx'
import { grad } from './ui.jsx'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const WPS = 0.5 // fallback seconds per word when no recorded clip is available

/** Lay out cues: real narration length + pauses stretched so the session fills the chosen time. */
function buildCues(script, totalSec, manifest, voice) {
  const spoken = script.map(([text]) => clipFor(manifest, text, voice)?.d ?? text.split(/\s+/).length * WPS)
  const speech = spoken.reduce((a, b) => a + b, 0)
  const pauses = script.reduce((s, [, p]) => s + p, 0)
  const scale = Math.max(0.3, (totalSec - 3 - speech) / pauses)
  let t = 2
  const cues = script.map(([text, p], i) => { const cue = { t, text, d: spoken[i] }; t += spoken[i] + p * scale; return cue })
  return { cues, end: Math.max(totalSec, t + 2) }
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

export default function Player({ item, minutes, ambient: ambient0, voice: voice0, voiceName: voiceName0, settings, onEnd }) {
  const [manifest, setManifest] = useState(null)
  const [ready, setReady] = useState(item.kind !== 'guided')
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [ambient, setAmbient] = useState(ambient0)
  const [voice, setVoice] = useState(voice0)
  const [voiceName, setVoiceName] = useState(voiceName0)
  const [showMix, setShowMix] = useState(false)
  const last = useRef(0)
  const finished = useRef(false)

  const layout = useMemo(() => (item.kind === 'guided' ? buildCues(item.script, minutes * 60, manifest, voiceName) : { cues: [], end: minutes * 60 }), [item, minutes, manifest, voiceName])
  const cues = layout.cues
  const total = layout.end
  const cueIdx = cues.findLastIndex(c => c.t <= elapsed)

  // load narration manifest + warm the cache for this session
  useEffect(() => {
    if (item.kind !== 'guided') return
    loadVoices().then(m => { setManifest(m); if (m) preloadClips(m, voiceName, item.script.map(x => x[0])); setReady(true) })
  }, [item, voiceName])

  // clock
  useEffect(() => {
    if (!playing || !ready) return
    last.current = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const d = (now - last.current) / 1000; last.current = now
      setElapsed(e => e + d)
    }, 200)
    return () => clearInterval(id)
  }, [playing, ready])

  // start / cleanup
  useEffect(() => {
    if (settings.bell) bell(0.9)
    let lock
    navigator.wakeLock?.request('screen').then(l => (lock = l)).catch(() => {})
    keepAwake(true)
    return () => { stopAmbient(1); stopClip(); lock?.release?.(); keepAwake(false) }
  }, [settings.bell])

  const speaking = useRef(false)
  const duck = on => { speaking.current = on; setAmbientVolume(settings.ambientVolume * (on ? 0.55 : 1)) }
  useEffect(() => { if (playing && ready) startAmbient(ambient, settings.ambientVolume * (speaking.current ? 0.55 : 1)); else stopAmbient(0.6) }, [ambient, playing, ready, settings.ambientVolume])

  // speak cues
  useEffect(() => {
    if (cueIdx < 0 || !voice || !manifest) return
    const clip = clipFor(manifest, cues[cueIdx].text, voiceName)
    if (!clip) return
    duck(true)
    playClip(voiceName, clip, { onDone: () => duck(false) })
  }, [cueIdx, voiceName]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!voice) { stopClip(); duck(false) } else if (playing) resumeClip(); else pauseClip() }, [playing, voice]) // eslint-disable-line react-hooks/exhaustive-deps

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

  useBack(true, () => end())
  const end = () => onEnd(elapsed >= 60 ? { minutes: Math.max(1, Math.round(elapsed / 60)), completed: false } : null)
  const left = Math.max(0, Math.ceil(total - elapsed))
  const caption = item.kind === 'guided' ? (!ready ? 'Preparing…' : cueIdx >= 0 ? cues[cueIdx].text : 'Settling in…')
    : item.kind === 'breath' ? breath.label : 'Just be'
  const orbScale = breath ? breath.level : 0.8

  return (
    <div className="player" style={{ background: grad(item.hue) }}>
      <div className="player-top">
        <button className="icon-btn glass" onClick={end} aria-label={tr("End session")}><Icon name="x" /></button>
        <div className="player-title">{item.title}</div>
        <button className="icon-btn glass" onClick={() => setShowMix(m => !m)} aria-label={tr("Sound options")}><Icon name="vol" /></button>
      </div>

      {showMix && (
        <div className="mix glass">
          <div className="mix-row">
            {Object.entries(AMBIENTS).map(([k, a]) => (
              <button key={k} className={`chip ${ambient === k ? 'on' : ''}`} onClick={() => setAmbient(k)}>{a.icon} {a.label}</button>
            ))}
          </div>
          {item.kind === 'guided' && manifest && (
            <div className="mix-row mix-voice">
              <button className={`chip ${!voice ? 'on' : ''}`} onClick={() => setVoice(false)}>{tr("Captions only")}</button>
              {Object.entries(VOICES).map(([k, v]) => <button key={k} className={`chip ${voice && voiceName === k ? 'on' : ''}`} onClick={() => { setVoice(true); setVoiceName(k) }}>🎙️ {v.label}</button>)}
            </div>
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
        <button className="play-btn" onClick={() => setPlaying(p => !p)} aria-label={playing ? tr("Pause") : tr("Resume")}>
          <Icon name={playing ? 'pause' : 'play'} size={30} fill stroke={0} />
        </button>
      </div>
    </div>
  )
}
