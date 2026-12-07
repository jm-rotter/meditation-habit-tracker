import { useEffect, useMemo, useState } from 'react'
import { sessionById } from './content.js'
import { PROGRAMS, ProgramCard } from './Programs.jsx'
import { AMBIENTS, VOICES, audioCtx, loadVoices } from './audio.js'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { Chips, Sheet, grad } from './ui.jsx'
import { haptic } from './ux.jsx'
import { BROWSE, browse, defaultMinutes, forYou, itemKey, toggleFav } from './mindPicks.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const KIND_LABEL = { breath: 'Breathing', silent: 'Timer' }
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
        {key && <button type="button" className={`fav-btn ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? tr("Remove from favourites") : tr("Add to favourites")}
          onClick={() => { haptic(); updateSettings({ favMeds: toggleFav(favs, key) }) }}>
          <Icon name="heart" size={20} fill={fav} stroke={2} />
        </button>}
      </div>
      <h3 className="label">{tr("Duration")}</h3>
      <Chips options={item.durations} value={minutes} onChange={setMinutes} render={m => `${m} min`} />
      <h3 className="label">{tr("Background sound")}</h3>
      <div className="chips wrap">
        {Object.entries(AMBIENTS).map(([k, a]) => (
          <button key={k} className={`chip ${ambient === k ? 'on' : ''}`} onClick={() => setAmbient(k)}>{a.icon} {a.label}</button>
        ))}
      </div>
      {item.kind === 'guided' && <>
        <h3 className="label">{tr("Voice")}</h3>
        <div className="chips wrap">
          <button className={`chip ${!voice ? 'on' : ''}`} onClick={() => setVoice(false)}>{tr("Captions only")}</button>
          {Object.entries(VOICES).map(([k, v]) => (
            <button key={k} className={`chip ${voice && voiceName === k ? 'on' : ''}`} onClick={() => { setVoice(true); setVoiceName(k) }}>🎙️ {v.label} <small className="muted">{v.desc.split(' · ')[1]}</small></button>
          ))}
        </div>
      </>}
      <button className="primary big" onClick={() => { audioCtx(); onBegin({ item, minutes, ambient, voice, voiceName }) }}>
        <Icon name="play" size={18} fill stroke={0} /> {tr("Begin")}</button>
    </Sheet>
  )
}

// Night belongs to the evening it started on, so 1am still reads tonight's mood.
const moodKey = (now = new Date()) => dayKey(new Date(now.getTime() - 4 * 36e5))
const hourLabel = h => (h >= 20 || h < 4 ? 'Wind down' : h < 11 ? 'This morning' : h < 17 ? 'Midday reset' : 'This evening')

/** The one For you card: the next day of your program, else a session for this time of day. */
function ForYou({ pick, hour, start, openProgram }) {
  const prog = pick.kind === 'program', day = prog && pick.program.days[pick.next], s = day && sessionById(day.session)
  const tag = prog ? `Continue · Day ${pick.next + 1} of ${pick.program.days.length}` : `${hourLabel(hour)} · ${pick.minutes} min`
  const title = prog ? pick.program.title : pick.title
  return (
    <button type="button" className="med-card mind-pick" style={{ background: grad(prog ? pick.program.hue : pick.hue) }}
      onClick={() => (prog ? openProgram(pick.program) : start({ ...pick, lastMinutes: pick.minutes }))} aria-label={`${tag}: ${title}`}>
      <span className="med-tag">{tag}</span>
      <span className="med-title">{title}</span>
      <span className="med-blurb">{prog ? tr("Next: {v1} · {day_minutes} min", { v1: s?.title, day_minutes: day.minutes }) : pick.blurb}</span>
      <span className="med-play"><Icon name="play" size={16} fill stroke={0} /></span>
    </button>
  )
}

function Row({ item, onClick }) {
  const min = range(item.durations)
  return (
    <button type="button" className="row-item mind-row" onClick={onClick} aria-label={`${item.title}, ${KIND_LABEL[item.kind] || item.category}, ${min}${item.fav ? ', favourite' : ''}`}>
      <b className="grow mind-row-title">{item.title}</b>
      {item.fav && <Icon name="heart" size={14} fill stroke={2} className="mind-fav" />}
      <span className="muted small mind-min">{min}</span>
      <span className="mind-play" style={{ background: grad(item.hue) }} aria-hidden="true"><Icon name="play" size={12} fill stroke={0} /></span>
    </button>
  )
}

export default function Meditate({ start, openProgram, openSleep }) {
  const { sessions, programs, settings, moods } = useData()
  const [cat, setCat] = useState('All')
  const now = new Date(), hour = now.getHours(), today = dayKey(now), mood = moods[moodKey(now)]
  const pick = useMemo(() => forYou({ programs, sessions, hour, today, mood }), [programs, sessions, hour, today, mood])
  const rows = useMemo(() => browse(cat, undefined, settings.favMeds), [cat, settings.favMeds])
  const progs = PROGRAMS.filter(p => p.id !== pick?.program?.id)
  return (
    <section>
      <header className="page-head"><h1 className="serif">{tr("Mind")}</h1><p className="muted">{tr("Guided sessions, programs, sleep and breathing.")}</p></header>
      {pick && <><h2 className="section first">{tr("For you")}</h2><ForYou pick={pick} hour={hour} start={start} openProgram={openProgram} /></>}
      <h2 className={`section ${pick ? '' : 'first'}`}>{tr("Programs")}</h2>
      <div className="hscroll mind-programs">{progs.map(p => <ProgramCard key={p.id} p={p} onOpen={openProgram} />)}</div>
      <h2 className="section">{tr("Browse")}</h2>
      <Chips options={BROWSE} value={cat} onChange={setCat} />
      <div className="card list-card mind-list">
        {cat === 'Sleep' && <button type="button" className="row-item mind-row" onClick={openSleep}>
          <b className="grow mind-row-title">{tr("Sleep sounds")}</b>
          <span className="muted small mind-min">{tr("Mix and fade")}</span>
          <span className="mind-play mind-moon" aria-hidden="true">🌙</span>
        </button>}
        {rows.map(it => <Row key={it.key} item={it} onClick={() => start(it)} />)}
      </div>
    </section>
  )
}
