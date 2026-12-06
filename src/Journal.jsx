import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { JOURNAL_PROMPTS, MOODS } from './content.js'
import { dayKey, parseKey } from './store.js'
import { Empty, Sheet } from './ui.jsx'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import JournalPrompt from './JournalPrompt.jsx'
import { prompts, useCoachAnswer, useLocalAI } from './ai.js'
import { MIN_ENTRIES, entryHasTheme, monthPrompt, moodTone, recent, themes } from './journalThemes.js'
import { GOOD_THINGS, entryMonths, excerpt, filterEntries, joinGoodThings, journalStatsLine, onThisDay } from './journalStats.js'

const fmtDay = k => parseKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const fmtMonth = m => { const d = parseKey(m + '-01'); return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'short', year: 'numeric' }) }

/** five-emoji mood picker; tapping the selected mood again clears it */
function MoodPicker({ value, onChange }) {
  return (
    <div className="j-moods" role="group" aria-label="Mood for this entry">
      {MOODS.map(([emoji, label], i) => (
        <button key={label} type="button" className={value === i + 1 ? 'on' : ''} aria-pressed={value === i + 1} aria-label={label} title={label}
          onClick={() => onChange(value === i + 1 ? null : i + 1)}>{emoji}</button>
      ))}
    </div>
  )
}

/** "Reflect with your coach": an on-device reflection on a saved entry, kept with the entry. */
function Reflect({ entry }) {
  const ai = useLocalAI()
  const { updateJournal } = useData()
  const { text, busy, run, stop } = useCoachAnswer()
  const saved = entry.reflection
  if (!ai.ready && !saved) return null
  const go = () => run(() => prompts.reflect(entry, entry.mood ? MOODS[entry.mood - 1][1] : null))
  const shown = busy || text ? text : saved
  return (
    <div className="ai-card">
      <div className="row-between"><b><span className="ai-orb sm">✨</span> Coach's reflection</b>
        {busy ? <button className="link" onClick={stop}>Stop</button> : ai.ready && <button className="link" onClick={go}>{shown ? 'Again' : 'Reflect'}</button>}</div>
      {shown ? <p className="ai-text">{shown}{busy && <span className="caret" />}</p> : <p className="muted small">Get a gentle reflection and a follow-up question. Private, on this phone.</p>}
      {!busy && text && text !== saved && <button className="link" onClick={() => updateJournal(entry.id, { reflection: text })}>Keep with this entry</button>}
    </div>
  )
}

export function JournalSheet({ entry, onClose }) {
  const { addJournal, updateJournal, removeJournal, moods } = useData()
  const { confirm } = useUX()
  const [prompt, setPrompt] = useState(entry?.prompt ?? '')
  const [text, setText] = useState(entry?.text || '')
  const [mood, setMood] = useState(entry ? entry.mood ?? null : moods[dayKey()] || null)
  const [good, setGood] = useState(false) // 'Three good things' mode (new entries only)
  const [lines, setLines] = useState(['', '', ''])
  const pickMood = m => { setMood(m); if (entry) updateJournal(entry.id, { mood: m }) }
  // switching modes never drops writing: the good-things toggle is only offered while the textarea is empty,
  // and going back to writing carries any filled lines into the textarea
  const canGood = !entry && !text.trim()
  const backToWriting = () => {
    const t = joinGoodThings(lines)
    if (t) { setText(t); setPrompt(GOOD_THINGS) }
    setLines(['', '', '']); setGood(false)
  }
  const save = () => {
    if (good) {
      const t = joinGoodThings(lines)
      if (t) addJournal({ prompt: GOOD_THINGS, text: t, mood })
      else if (text.trim()) addJournal({ prompt, text: text.trim(), mood })
      return onClose()
    }
    if (!text.trim()) return onClose()
    entry ? updateJournal(entry.id, { prompt, text: text.trim() }) : addJournal({ prompt, text: text.trim(), mood })
    onClose()
  }
  return (
    <Sheet title={entry ? 'Journal entry' : 'New entry'} onClose={save} tall>
      <div className="form">
        <div className="j-mood-row"><span className="muted small">{entry ? 'Mood' : 'How are you feeling?'}</span><MoodPicker value={mood} onChange={pickMood} /></div>
        {good ? <div className="prompt-card"><span className="muted small">Gratitude</span><p className="serif">{GOOD_THINGS}</p>
          <span className="muted small">Small things count. One is enough.</span><br />
          <button type="button" className="link" onClick={backToWriting}>Back to writing</button></div>
          : prompt ? <div className="prompt-card"><span className="muted small">Prompt</span><p className="serif">{prompt}</p>
          <button className="link" onClick={() => setPrompt(JOURNAL_PROMPTS[(JOURNAL_PROMPTS.indexOf(prompt) + 1) % JOURNAL_PROMPTS.length])}>Another prompt</button>
          <button className="link" onClick={() => setPrompt('')}> · Free write</button>
          {canGood && <button type="button" className="link" onClick={() => setGood(true)}> · {GOOD_THINGS}</button>}</div>
          : <div>
            {canGood && <button type="button" className="link" onClick={() => setGood(true)}>{GOOD_THINGS}</button>}</div>}
        {entry && <Reflect entry={entry} />}
        {!entry && !good && !prompt && <JournalPrompt mood={mood} text={text} setText={setText} />}
        {good ? <div className="j-good">
          {lines.map((l, i) => <label key={i}><span aria-hidden="true">{i + 1}.</span>
            <input value={l} autoFocus={i === 0} aria-label={`Good thing ${i + 1}`} placeholder={['Something that went well', 'Someone you appreciate', 'A small pleasure'][i]}
              onChange={e => setLines(ls => ls.map((x, j) => j === i ? e.target.value : x))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest('.j-good').querySelectorAll('input')[i + 1]?.focus() } }} /></label>)}
        </div>
          : <textarea className="journal-text" autoFocus={!entry} value={text} onChange={e => setText(e.target.value)} placeholder="Write freely. Nobody else will read this." rows={10} />}
        <div className="btn-row">
          {entry && <button className="danger" aria-label="Delete entry" onClick={async () => { if (await confirm({ title: 'Delete this entry?', danger: true, ok: 'Delete' })) { removeJournal(entry.id); onClose() } }}><Icon name="trash" size={18} /></button>}
          <button className="primary grow" onClick={save}>Save</button>
        </div>
      </div>
    </Sheet>
  )
}

/** 'Themes this month': recurring words as chips tinted by average mood, plus an on-demand model summary */
function Themes({ journal, todayKey, theme, setTheme }) {
  const ai = useLocalAI()
  const { text, busy, run, stop } = useCoachAnswer()
  const last = useMemo(() => recent(journal, todayKey), [journal, todayKey])
  const list = useMemo(() => themes(journal, todayKey, { max: 12 }).filter(t => t.count > 1).slice(0, 5), [journal, todayKey])
  if (last.length < MIN_ENTRIES || !list.length) return null
  return (
    <div className="j-themes">
      <div className="row-between"><span className="muted small">Themes this month</span>
        {ai.ready && (busy ? <button type="button" className="link" onClick={stop}>Stop</button> : <button type="button" className="link" onClick={() => run(() => monthPrompt(last))}>Summarise my month</button>)}</div>
      <div className="chips j-filter" role="group" aria-label="Filter by theme">
        {list.map(t => <button key={t.word} type="button" className={`chip small-chip j-theme tone-${moodTone(t.mood)} ${theme === t.word ? 'on' : ''}`} aria-pressed={theme === t.word}
          title={t.mood ? `Average mood ${t.mood.toFixed(1)} of 5` : 'No mood logged'} onClick={() => setTheme(theme === t.word ? null : t.word)}>{t.word} {t.count}</button>)}
      </div>
      {(busy || text) && <p className="ai-text j-summary">{text}{busy && <span className="caret" />}</p>}
    </div>
  )
}

export default function Journal() {
  const { journal } = useData()
  const [sheet, setSheet] = useState(null)
  const [q, setQ] = useState('')
  const [mood, setMood] = useState(null)
  const [month, setMonth] = useState(null)
  const [theme, setTheme] = useState(null)
  const todayKey = dayKey()
  const many = journal.length > 3
  const sorted = useMemo(() => [...journal].sort((a, b) => b.ts - a.ts), [journal])
  const list = useMemo(() => {
    if (!many) return sorted
    const f = filterEntries(sorted, { mood, month, q })
    return theme ? f.filter(j => entryHasTheme(j, theme)) : f
  }, [sorted, many, mood, month, q, theme])
  const months = useMemo(() => entryMonths(journal), [journal])
  const otd = useMemo(() => onThisDay(journal, todayKey)[0], [journal, todayKey])
  const statsLine = journalStatsLine(journal, todayKey)
  const filtering = many && (q.trim() || mood || month || theme)
  const clear = () => { setQ(''); setMood(null); setMonth(null); setTheme(null) }
  const today = journal.filter(j => j.date === todayKey).length
  return (
    <div>
      {statsLine && <p className="muted small j-stats">{statsLine}</p>}
      <button className="card write-card" onClick={() => setSheet({ isNew: true })}>
        <span className="write-icon">✍️</span>
        <div className="grow"><b>{today ? 'Add another entry' : 'Write today’s entry'}</b><div className="muted small">{JOURNAL_PROMPTS[Math.floor(Date.now() / 864e5) % JOURNAL_PROMPTS.length]}</div></div>
        <Icon name="chevron" />
      </button>
      {otd && !filtering && <button className="card j-otd" onClick={() => setSheet(otd.entry)}>
        <div className="j-head"><span className="j-otd-label">{otd.label}</span><span className="muted small">{fmtDay(otd.entry.date)}{otd.entry.mood ? ` · ${MOODS[otd.entry.mood - 1][0]}` : ''}</span></div>
        <p>{excerpt(otd.entry.text)}</p>
      </button>}
      {many && <>
        <input className="search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search entries" aria-label="Search entries" />
        <div className="chips j-filter" role="group" aria-label="Filter by mood">
          <button type="button" className={`chip small-chip ${!mood ? 'on' : ''}`} aria-pressed={!mood} onClick={() => setMood(null)}>All</button>
          {MOODS.map(([emoji, label], i) => <button key={label} type="button" className={`chip small-chip ${mood === i + 1 ? 'on' : ''}`} aria-pressed={mood === i + 1} aria-label={label} title={label} onClick={() => setMood(mood === i + 1 ? null : i + 1)}>{emoji}</button>)}
        </div>
        <div className="chips j-filter" role="group" aria-label="Filter by month">
          {months.map(m => <button key={m} type="button" className={`chip small-chip ${month === m ? 'on' : ''}`} aria-pressed={month === m} onClick={() => setMonth(month === m ? null : m)}>{fmtMonth(m)}</button>)}
        </div>
        <Themes journal={journal} todayKey={todayKey} theme={theme} setTheme={setTheme} />
      </>}
      {list.length === 0 && (filtering
        ? <div className="j-empty"><Empty emoji="🔍" title="No matches" text="No entries fit these filters." /><button type="button" className="ghost" onClick={clear}>Clear filters</button></div>
        : <Empty emoji="📓" title="Your journal is empty" text="A few lines a day builds self-awareness. Entries stay on this device." />)}
      <div className="journal-list">
        {list.map(j => (
          <button key={j.id} className="card journal-item" onClick={() => setSheet(j)}>
            <div className="j-head"><b>{fmtDay(j.date)}</b>{j.mood && <span role="img" aria-label={MOODS[j.mood - 1][1]}>{MOODS[j.mood - 1][0]}</span>}</div>
            {j.prompt && <div className="muted small">{j.prompt}</div>}
            <p>{j.text.length > 180 ? j.text.slice(0, 180) + '…' : j.text}</p>
          </button>
        ))}
      </div>
      {sheet && <JournalSheet entry={sheet.isNew ? null : journal.find(j => j.id === sheet.id) || sheet} onClose={() => setSheet(null)} />}
    </div>
  )
}
