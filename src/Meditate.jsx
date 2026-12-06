import { useEffect, useMemo, useState } from 'react'
import { BREATHING, CATEGORIES, MEDITATIONS, SILENT, sessionById } from './content.js'
import { PROGRAMS, ProgramCard } from './Programs.jsx'
import { AMBIENTS, VOICES, audioCtx, loadVoices } from './audio.js'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { Chips, Empty, Sheet, grad } from './ui.jsx'
import { haptic } from './ux.jsx'
import { TIME_BUCKETS, continueProgram, defaultMinutes, favItems, fitsTime, itemKey, recentItems, toggleFav } from './mindPicks.js'
import Icon from './Icon.jsx'
import WindDownCard from './WindDownCard.jsx'

const TIME_LABEL = { any: 'Any', 5: '5 min', 10: '10 min', '15+': '15+ min' }
const KIND_LABEL = { breath: 'Breath', silent: 'Timer' }
const range = d => `${d[0]}${d.length > 1 ? `–${d[d.length - 1]}` : ''} min`

export function SessionSheet({ item, onClose, onBegin, initialMinutes }) {
  const { settings, updateSettings } = useData()
  const [minutes, setMinutes] = useState(() => defaultMinutes(item, initialMinutes ?? item.lastMinutes))
  const key = itemKey(item), favs = settings.favMeds || [], fav = !!key && favs.includes(key)
  const [ambient, setAmbient] = useState(item.kind === 'breath' || item.kind === 'silent' ? settings.defaultAmbient : (item.category === 'Sleep' ? 'ocean' : settings.defaultAmbient))
  const [voice, setVoice] = useState(settings.voice)
  const [voiceName, setVoiceName] = useState(settings.voiceName)
  useEffect(() => { loadVoices() }, [])
  return (
    <Sheet title={item.title} onClose={onClose}>
      <div className={`sheet-hero ${key ? 'has-fav' : ''}`} style={{ background: grad(item.hue) }}>
        <p>{item.blurb}</p>
        {key && <button type="button" className={`fav-btn ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
          onClick={() => { haptic(); updateSettings({ favMeds: toggleFav(favs, key) }) }}>
          <Icon name="heart" size={20} fill={fav} stroke={2} />
        </button>}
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

/** Small card for the For you rows: title + one line, reuses .med-card. */
function MiniCard({ item, tag, onClick }) {
  return (
    <button type="button" className="med-card fy-card" style={{ background: grad(item.hue) }} onClick={onClick} aria-label={`${item.title}, ${tag}`}>
      <span className="med-tag">{tag}</span>
      <span className="med-title">{item.title}</span>
      <span className="med-play"><Icon name="play" size={14} fill stroke={0} /></span>
    </button>
  )
}

function ForYou({ cont, recent, favs, start, openProgram }) {
  const kind = it => KIND_LABEL[it.kind] || it.category
  const day = cont && cont.program.days[cont.next], next = day && sessionById(day.session)
  return <>
    <h2 className="section first">For you</h2>
    {cont && (
      <button type="button" className="med-card fy-continue" style={{ background: grad(cont.program.hue) }} onClick={() => openProgram(cont.program)}
        aria-label={`Continue: ${cont.program.title} · Day ${cont.next + 1}`}>
        <span className="program-icon" aria-hidden="true">{cont.program.icon}</span>
        <span className="med-tag">Continue · Day {cont.next + 1} of {cont.program.days.length}</span>
        <span className="med-title">{cont.program.title}</span>
        {next && <span className="med-blurb">Next: {next.title} · {day.minutes} min</span>}
        <span className="med-play"><Icon name="play" size={16} fill stroke={0} /></span>
      </button>
    )}
    {recent.length > 0 && <>
      <h3 className="label">Recent</h3>
      <div className="hscroll fy-row">
        {recent.map(it => <MiniCard key={it.key} item={it} tag={`${kind(it)} · ${it.lastMinutes} min`} onClick={() => start(it)} />)}
      </div>
    </>}
    {favs.length > 0 && <>
      <h3 className="label">Favourites</h3>
      <div className="hscroll fy-row">
        {favs.map(it => <MiniCard key={it.key} item={it} tag={`${kind(it)} · ${range(it.durations)}`} onClick={() => start(it)} />)}
      </div>
    </>}
  </>
}

export default function Meditate({ start, openProgram, openSleep }) {
  const { sessions, programs, settings } = useData()
  const [cat, setCat] = useState('All')
  const [time, setTime] = useState('any')
  const inCat = MEDITATIONS.filter(m => cat === 'All' ? m.category !== 'Stories' : m.category === cat)
  const guided = inCat.filter(m => fitsTime(m, time))
  const stories = MEDITATIONS.filter(m => m.category === 'Stories')
  const mk = (m, kind) => ({ ...m, kind })
  const tag = m => `${m.category} · ${range(m.durations)}`
  const cont = useMemo(() => continueProgram(programs, PROGRAMS, dayKey()), [programs])
  const recent = useMemo(() => recentItems(sessions), [sessions])
  const favs = useMemo(() => favItems(settings.favMeds), [settings.favMeds])
  const forYou = cat === 'All' && (cont || recent.length > 0 || favs.length > 0)
  const reset = () => { setCat('All'); setTime('any') }
  return (
    <section>
      <header className="page-head"><h1 className="serif">Mind</h1><p className="muted">Guided sessions, programs, sleep and breathing.</p></header>
      {cat === 'All' && <WindDownCard start={start} />}
      {forYou && <ForYou cont={cont} recent={recent} favs={favs} start={start} openProgram={openProgram} />}
      {cat === 'All' && <>
        <h2 className={`section ${forYou ? '' : 'first'}`}>Programs</h2>
        <div className="hscroll">{PROGRAMS.map(p => <ProgramCard key={p.id} p={p} onOpen={openProgram} />)}</div>
        <button className="sleep-banner" onClick={openSleep}>
          <span className="sb-moon">🌙</span>
          <div className="grow"><b>Sleep sounds</b><span>Mix rain, fire, ocean and night sounds with a fading sleep timer</span></div>
          <Icon name="chevron" />
        </button>
      </>}
      <h2 className="section">Sessions</h2>
      <Chips options={CATEGORIES} value={cat} onChange={setCat} />
      <div className="time-chips" role="group" aria-label="Session length">
        <Chips options={TIME_BUCKETS} value={time} onChange={setTime} render={t => TIME_LABEL[t]} />
      </div>
      {guided.length ? (
        <div className="grid-cards">
          {guided.map(m => <Card key={m.id} item={m} tag={tag(m)} onClick={() => start(mk(m, 'guided'))} />)}
        </div>
      ) : (
        <div className="fy-empty">
          <Empty emoji="🕊️" title="Nothing at this length" text={`No ${cat === 'All' ? '' : `${cat.toLowerCase()} `}sessions fit ${TIME_LABEL[time].toLowerCase()}. Try another length or category.`} />
          <button type="button" className="ghost" onClick={reset}>Show all</button>
        </div>
      )}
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
