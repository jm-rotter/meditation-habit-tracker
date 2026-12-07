import { useEffect, useRef, useState } from 'react'
import { AMBIENTS, MIXES, activeLayers, audioCtx, setLayerVolume, startLayer, stopAllLayers, stopLayer } from './audio.js'
import { useData } from './data.jsx'
import { keepAwake } from './native.js'
import { Chips, Toggle } from './ui.jsx'
import { useBack, useUX } from './ux.jsx'
import { bedOf, fmtHM, suggestBedtime, syncBedtimeNudge } from './bedtimeNudge.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const TIMERS = [15, 30, 45, 60, 90, 0]

/** the one sleep notification worth having: wind down 30 min before a bedtime from your own wake time */
function BedNudge() {
  const { settings, sleep, updateSettings } = useData()
  const { toast } = useUX()
  const cfg = { on: false, bed: null, ...settings.bedNudge }, goal = settings.sleepTarget || 8
  const sug = suggestBedtime(sleep, goal), bed = bedOf(cfg, sleep, goal)
  const set = patch => updateSettings({ bedNudge: { ...cfg, ...patch } })
  const toggle = async on => {
    if (on && !(await syncBedtimeNudge({ sleepTarget: goal, bedNudge: { ...cfg, on } }, sleep))) { toast(tr("Allow notifications for Daylily to get the nudge")); return }
    set({ on })
  }
  return (
    <div className="bed-nudge">
      <div className="bed-nudge-head"><div><strong>{tr("Bedtime nudge")}</strong><small>{cfg.on ? tr("Reminds you 30 min before bed") : tr("One quiet reminder before bed")}</small></div>
        <Toggle on={cfg.on} onChange={toggle} label={tr("Bedtime nudge")} /></div>
      <small className="bed-nudge-line">{sug.fallback ? tr("Not enough nights yet, so using a 7:00am wake. ") : tr("Usually up at {v1}. ", { v1: fmtHM(sug.wake) })}{tr("For {goal}h of sleep, bed by", { goal })} <input type="time" value={bed} onChange={e => e.target.value && set({ bed: e.target.value })} aria-label={tr("Bedtime")} /> {cfg.bed && <><button type="button" className="link" onClick={() => set({ bed: null })}>{tr("Use suggested")}</button></>}</small>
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
      <div className="sleep-sub">{timer ? tr("Sounds fade out in {v1} min", { v1: Math.ceil(left / 60) }) : tr("Playing until you stop")}</div>
      <div className="sleep-layers">{Object.keys(layers).map(k => <span key={k}>{AMBIENTS[k].icon}</span>)}</div>
      <button className="ghost glass-btn" onClick={e => { e.stopPropagation(); onClose() }}>{tr("Stop")}</button>
      <p className="sleep-hint">{tr("Tap to wake the screen. Keep the app open while you sleep.")}</p>
    </div>
  )

  return (
    <div className="sleep-mixer">
      <div className="player-top">
        <button className="icon-btn glass" onClick={onClose} aria-label={tr("Close")}><Icon name="x" /></button>
        <div className="player-title">{tr("Sleep sounds")}</div><span style={{ width: 42 }} />
      </div>
      <div className="sleep-body">
        <h3 className="label light">{tr("Mixes")}</h3>
        <div className="mix-presets">{MIXES.map(m => <button key={m.id} className="mix-preset" onClick={() => setLayers({ ...m.layers })}><span>{m.icon}</span><small>{m.name}</small></button>)}</div>
        <h3 className="label light">{tr("Build your own")}</h3>
        <div className="layer-list">
          {Object.entries(AMBIENTS).filter(([k]) => k !== 'none').map(([k, a]) => (
            <div key={k} className={`layer ${k in layers ? 'on' : ''}`}>
              <button className="layer-btn" onClick={() => toggle(k)}><span>{a.icon}</span><small>{a.label}</small></button>
              {k in layers && <input type="range" min="0.05" max="1" step="0.05" value={layers[k]} onChange={e => setLayers(l => ({ ...l, [k]: +e.target.value }))} aria-label={tr("{a_label} volume", { a_label: a.label })} />}
            </div>
          ))}
        </div>
        <h3 className="label light">{tr("Bedtime")}</h3>
        <BedNudge />
        <h3 className="label light">{tr("Sleep timer")}</h3>
        <Chips options={TIMERS} value={timer} onChange={setTimer} render={t => (t ? `${t} min` : '∞')} />
        <button className="primary big" disabled={!Object.keys(layers).length} onClick={start}><Icon name="moon" size={18} /> {tr("Start sleep")}</button>
      </div>
    </div>
  )
}
