import { useEffect, useState } from 'react'
import { BREATHING, CATEGORIES, MEDITATIONS, SILENT } from './content.js'
import { PROGRAMS, ProgramCard } from './Programs.jsx'
import { AMBIENTS, VOICES, audioCtx, loadVoices } from './audio.js'
import { useData } from './data.jsx'
import { Chips, Sheet, Toggle, grad } from './ui.jsx'
import Icon from './Icon.jsx'

export function SessionSheet({ item, onClose, onBegin }) {
  const { settings } = useData()
  const [minutes, setMinutes] = useState(item.durations[Math.min(1, item.durations.length - 1)])
  const [ambient, setAmbient] = useState(item.kind === 'breath' || item.kind === 'silent' ? settings.defaultAmbient : (item.category === 'Sleep' ? 'ocean' : settings.defaultAmbient))
  const [voice, setVoice] = useState(settings.voice)
  const [voiceName, setVoiceName] = useState(settings.voiceName)
  useEffect(() => { loadVoices() }, [])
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
      {item.kind === 'guided' && <>
        <h3 className="label">Voice</h3>
        <div className="chips wrap">
          <button className={`chip ${!voice ? 'on' : ''}`} onClick={() => setVoice(false)}>Captions only</button>
          {Object.entries(VOICES).map(([k, v]) => (
            <button key={k} className={`chip ${voice && voiceName === k ? 'on' : ''}`} onClick={() => { setVoice(true); setVoiceName(k) }}>🎙️ {v.label} <small className="muted">{v.desc.split(' · ')[1]}</small></button>
          ))}
        </div>
      </>}
      <button className="primary big" onClick={() => { audioCtx(); onBegin({ item, minutes, ambient, voice, voiceName }) }}>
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

export default function Meditate({ start, openProgram, openSleep }) {
  const [cat, setCat] = useState('All')
  const guided = MEDITATIONS.filter(m => cat === 'All' ? m.category !== 'Stories' : m.category === cat)
  const stories = MEDITATIONS.filter(m => m.category === 'Stories')
  const mk = (m, kind) => ({ ...m, kind })
  const tag = m => `${m.category} · ${m.durations[0]}${m.durations.length > 1 ? `–${m.durations[m.durations.length - 1]}` : ''} min`
  return (
    <section>
      <header className="page-head"><h1 className="serif">Meditate</h1><p className="muted">Programs, guided sessions, sleep and breathing.</p></header>
      {cat === 'All' && <>
        <h2 className="section first">Programs</h2>
        <div className="hscroll">{PROGRAMS.map(p => <ProgramCard key={p.id} p={p} onOpen={openProgram} />)}</div>
        <button className="sleep-banner" onClick={openSleep}>
          <span className="sb-moon">🌙</span>
          <div className="grow"><b>Sleep sounds</b><span>Mix rain, fire, ocean and night sounds with a fading sleep timer</span></div>
          <Icon name="chevron" />
        </button>
      </>}
      <h2 className="section">Sessions</h2>
      <Chips options={CATEGORIES} value={cat} onChange={setCat} />
      <div className="grid-cards">
        {guided.map(m => <Card key={m.id} item={m} tag={tag(m)} onClick={() => start(mk(m, 'guided'))} />)}
      </div>
      {cat === 'All' && <>
        <h2 className="section">Sleep stories</h2>
        <div className="hscroll">{stories.map(m => <Card key={m.id} item={m} tag={tag(m)} onClick={() => start(mk(m, 'guided'))} />)}</div>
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
