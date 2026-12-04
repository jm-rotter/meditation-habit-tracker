import { useEffect, useRef, useState } from 'react'
import { AMBIENTS, MIXES, activeLayers, audioCtx, setLayerVolume, startLayer, stopAllLayers, stopLayer } from './audio.js'
import { useData } from './data.jsx'
import { keepAwake } from './native.js'
import { Chips } from './ui.jsx'
import { useBack } from './ux.jsx'
import Icon from './Icon.jsx'

const TIMERS = [15, 30, 45, 60, 90, 0]

/** Full-screen sleep soundscape mixer with a fading sleep timer */
export default function Sleep({ onClose }) {
  const { mix, setMixState } = useData()
  const [layers, setLayers] = useState(mix.layers || { rain: 0.6 })
  const [timer, setTimer] = useState(mix.timer ?? 30)
  const [running, setRunning] = useState(false)
  const [left, setLeft] = useState(0)
  const [dim, setDim] = useState(false)
  const [clock, setClock] = useState(new Date())
  const fading = useRef(false)

  // live-preview layers while mixing
  useEffect(() => {
    audioCtx()
    for (const k of activeLayers()) if (!(k in layers)) stopLayer(k, 0.6)
    for (const [k, v] of Object.entries(layers)) startLayer(k, v, 1)
    for (const [k, v] of Object.entries(layers)) setLayerVolume(k, v)
  }, [layers])
  useEffect(() => () => { stopAllLayers(1.5); keepAwake(false) }, [])
  useEffect(() => { const id = setInterval(() => setClock(new Date()), 15000); return () => clearInterval(id) }, [])

  useEffect(() => {
    if (!running || !timer) return
    const id = setInterval(() => setLeft(l => {
      const n = l - 1
      if (n <= 60 && !fading.current) { fading.current = true; stopAllLayers(60) } // gentle one-minute fade-out
      if (n <= 0) { clearInterval(id); setTimeout(onClose, 500) }
      return n
    }), 1000)
    return () => clearInterval(id)
  }, [running, timer, onClose])

  const start = () => { setMixState({ layers, timer }); setRunning(true); setLeft(timer * 60); keepAwake(true); setTimeout(() => setDim(true), 8000) }
  const toggle = k => setLayers(l => { const n = { ...l }; if (k in n) delete n[k]; else n[k] = 0.5; return n })
  useBack(true, () => (dim ? setDim(false) : onClose()))

  if (running) return (
    <div className={`sleep-run ${dim ? 'dim' : ''}`} onClick={() => { setDim(false); clearTimeout(window.__dimT); window.__dimT = setTimeout(() => setDim(true), 8000) }}>
      <div className="sleep-clock">{clock.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</div>
      <div className="sleep-sub">{timer ? `Sounds fade out in ${Math.ceil(left / 60)} min` : 'Playing until you stop'}</div>
      <div className="sleep-layers">{Object.keys(layers).map(k => <span key={k}>{AMBIENTS[k].icon}</span>)}</div>
      <button className="ghost glass-btn" onClick={e => { e.stopPropagation(); onClose() }}>Stop</button>
      <p className="sleep-hint">Tap to wake the screen. Keep the app open while you sleep.</p>
    </div>
  )

  return (
    <div className="sleep-mixer">
      <div className="player-top">
        <button className="icon-btn glass" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        <div className="player-title">Sleep sounds</div><span style={{ width: 42 }} />
      </div>
      <div className="sleep-body">
        <h3 className="label light">Mixes</h3>
        <div className="mix-presets">{MIXES.map(m => <button key={m.id} className="mix-preset" onClick={() => setLayers({ ...m.layers })}><span>{m.icon}</span><small>{m.name}</small></button>)}</div>
        <h3 className="label light">Build your own</h3>
        <div className="layer-list">
          {Object.entries(AMBIENTS).filter(([k]) => k !== 'none').map(([k, a]) => (
            <div key={k} className={`layer ${k in layers ? 'on' : ''}`}>
              <button className="layer-btn" onClick={() => toggle(k)}><span>{a.icon}</span><small>{a.label}</small></button>
              {k in layers && <input type="range" min="0.05" max="1" step="0.05" value={layers[k]} onChange={e => setLayers(l => ({ ...l, [k]: +e.target.value }))} aria-label={`${a.label} volume`} />}
            </div>
          ))}
        </div>
        <h3 className="label light">Sleep timer</h3>
        <Chips options={TIMERS} value={timer} onChange={setTimer} render={t => (t ? `${t} min` : '∞')} />
        <button className="primary big" disabled={!Object.keys(layers).length} onClick={start}><Icon name="moon" size={18} /> Start sleep</button>
      </div>
    </div>
  )
}
