import { useState } from 'react'
import { BREATHING, CATEGORIES, MEDITATIONS, SILENT } from './content.js'
import { AMBIENTS, audioCtx, voiceAvailable } from './audio.js'
import { useData } from './data.jsx'
import { Chips, Sheet, Toggle, grad } from './ui.jsx'
import Icon from './Icon.jsx'

export function SessionSheet({ item, onClose, onBegin }) {
  const { settings } = useData()
  const [minutes, setMinutes] = useState(item.durations[Math.min(1, item.durations.length - 1)])
  const [ambient, setAmbient] = useState(item.kind === 'breath' || item.kind === 'silent' ? settings.defaultAmbient : (item.category === 'Sleep' ? 'ocean' : settings.defaultAmbient))
  const [voice, setVoice] = useState(settings.voice)
  return (
    <Sheet title={item.title} onClose={onClose}>
      <div className="sheet-hero" style={{ background: grad(item.hue) }}>
        <p>{item.blurb}</p>
      </div>
      <h3 className="label">Duration</h3>
      <Chips options={item.durations} value={minutes} onChange={setMinutes} render={m => `${m} min`} />
      <h3 className="label">Background sound</h3>
      <div className="chips wrap">
        {Object.entries(AMBIENTS).map(([k, a]) => (
          <button key={k} className={`chip ${ambient === k ? 'on' : ''}`} onClick={() => setAmbient(k)}>{a.icon} {a.label}</button>
        ))}
      </div>
      {item.kind === 'guided' && (
        <div className="row-between">
          <div><strong>Spoken guidance</strong><div className="muted small">{voiceAvailable() ? 'Uses your device’s voice. Captions always show.' : 'Voice not supported here. Captions will show.'}</div></div>
          <Toggle on={voice && voiceAvailable()} onChange={setVoice} label="Spoken guidance" />
        </div>
      )}
      <button className="primary big" onClick={() => { audioCtx(); onBegin({ item, minutes, ambient, voice: voice && voiceAvailable() }) }}>
        <Icon name="play" size={18} fill stroke={0} /> Begin
      </button>
    </Sheet>
  )
}

function Card({ item, onClick, tag }) {
  return (
    <button className="med-card" style={{ background: grad(item.hue) }} onClick={onClick}>
      <span className="med-tag">{tag}</span>
      <span className="med-title">{item.title}</span>
      <span className="med-blurb">{item.blurb}</span>
      <span className="med-play"><Icon name="play" size={16} fill stroke={0} /></span>
    </button>
  )
}

export default function Meditate({ start }) {
  const [cat, setCat] = useState('All')
  const guided = MEDITATIONS.filter(m => cat === 'All' || m.category === cat)
  const mk = (m, kind) => ({ ...m, kind })
  return (
    <section>
      <header className="page-head"><h1 className="serif">Meditate</h1><p className="muted">Guided sessions, breathing and silence.</p></header>
      <Chips options={CATEGORIES} value={cat} onChange={setCat} />
      <div className="grid-cards">
        {guided.map(m => <Card key={m.id} item={m} tag={`${m.category} · ${m.durations[0]}–${m.durations[m.durations.length - 1]} min`} onClick={() => start(mk(m, 'guided'))} />)}
      </div>
      {cat === 'All' && <>
        <h2 className="section">Breathing</h2>
        <div className="hscroll">
          {BREATHING.map(b => <Card key={b.id} item={b} tag="Breathing" onClick={() => start(mk(b, 'breath'))} />)}
        </div>
        <h2 className="section">Unguided</h2>
        <Card item={SILENT} tag="Timer" onClick={() => start(mk(SILENT, 'silent'))} />
      </>}
    </section>
  )
}
