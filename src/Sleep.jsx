import { useEffect, useRef, useState } from 'react'
import { AMBIENTS, MIXES, activeLayers, audioCtx, setLayerVolume, startLayer, stopAllLayers, stopLayer } from './audio.js'
import { useData } from './data.jsx'
import { keepAwake } from './native.js'
import { Chips, Segmented, Toggle } from './ui.jsx'
import { useBack, useUX } from './ux.jsx'
import { bedOf, fmtHM, suggestBedtime, syncBedtimeNudge } from './bedtimeNudge.js'
import Icon from './Icon.jsx'

const TIMERS = [15, 30, 45, 60, 90, 0]
const GOALS = [6, 7, 8, 9]

/** the one sleep notification worth having: wind down 30 min before a bedtime from your own wake time */
function BedNudge() {
  const { settings, sleep, updateSettings } = useData()
  const { toast } = useUX()
  const cfg = { on: false, goalH: 8, bed: null, ...settings.bedNudge }
  const sug = suggestBedtime(sleep, cfg.goalH), bed = bedOf(cfg, sleep)
  const set = patch => updateSettings({ bedNudge: { ...cfg, ...patch } })
  const toggle = async on => {
    if (on && !(await syncBedtimeNudge({ bedNudge: { ...cfg, on } }, sleep))) { toast('Allow notifications for Calm Habits to get the nudge'); return }
    set({ on })
  }
  return (
    <div className="bed-nudge">
      <div className="bed-nudge-head"><div><strong>Bedtime nudge</strong><small>{cfg.on ? 'Reminds you 30 min before bed' : 'One quiet reminder before bed'}</small></div>
        <Toggle on={cfg.on} onChange={toggle} label="Bedtime nudge" /></div>
      <small className="bed-nudge-line">{sug.fallback ? `Not enough nights yet, so using a 7:00am wake. ` : `Usually up at ${fmtHM(sug.wake)}. `}Bed by <input type="time" value={bed} onChange={e => e.target.value && set({ bed: e.target.value })} aria-label="Bedtime" /> {cfg.bed && <><button type="button" className="link" onClick={() => set({ bed: null })}>Use suggested</button></>}</small>
      <Segmented options={GOALS} value={cfg.goalH} onChange={g => set({ goalH: g, bed: null })} render={g => `${g}h`} />
    </div>
  )
}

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
        <h3 className="label light">Bedtime</h3>
        <BedNudge />
        <h3 className="label light">Sleep timer</h3>
        <Chips options={TIMERS} value={timer} onChange={setTimer} render={t => (t ? `${t} min` : '∞')} />
        <button className="primary big" disabled={!Object.keys(layers).length} onClick={start}><Icon name="moon" size={18} /> Start sleep</button>
      </div>
    </div>
  )
}
