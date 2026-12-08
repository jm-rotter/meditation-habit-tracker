import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { JOURNAL_PROMPTS, MOODS } from './content.js'
import { dayKey, parseKey } from './store.js'
import { Empty, Sheet } from './ui.jsx'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import JournalPrompt from './JournalPrompt.jsx'
import { prompts, useCoachAnswer, useLocalAI } from './ai.js'
import { MIN_ENTRIES, entryHasTheme, monthPrompt, moodTone, recent, themeChips } from './journalThemes.js'
import { GOOD_THINGS, entryMonths, filterEntries, firstLine, joinGoodThings, journalStatsLine, onThisDay, page } from './journalStats.js'
import { tr } from './i18n.js'

const fmtDay = k => parseKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const fmtMonth = m => { const d = parseKey(m + '-01'); return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'short', year: 'numeric' }) }

/** five-emoji mood picker; tapping the selected mood again clears it */
function MoodPicker({ value, onChange }) {
  return (
    <div className="j-moods" role="group" aria-label={tr("Mood for this entry")}>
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
      <div className="row-between"><b><span className="ai-orb sm"><Icon name="sparkle" size={14} /></span> {tr("Coach's reflection")}</b>
        {busy ? <button className="link" onClick={stop}>{tr("Stop")}</button> : ai.ready && <button className="link" onClick={go}>{shown ? tr("Again") : tr("Reflect")}</button>}</div>
      {shown ? <p className="ai-text">{shown}{busy && <span className="caret" />}</p> : <p className="muted small">{tr("Get a gentle reflection and a follow-up question. Private, on this phone.")}</p>}
      {!busy && text && text !== saved && <button className="link" onClick={() => updateJournal(entry.id, { reflection: text })}>{tr("Keep with this entry")}</button>}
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
    if (entry) updateJournal(entry.id, { prompt, text: text.trim() })
    else addJournal({ prompt, text: text.trim(), mood })
    onClose()
  }
  return (
    <Sheet title={entry ? tr("Journal entry") : tr("New entry")} onClose={save} tall>
      <div className="form">
        <div className="j-mood-row"><span className="muted small">{entry ? tr("Mood") : tr("How are you feeling?")}</span><MoodPicker value={mood} onChange={pickMood} /></div>
        {good ? <div className="prompt-card"><span className="muted small">{tr("Gratitude")}</span><p className="serif">{GOOD_THINGS}</p>
          <span className="muted small">{tr("Small things count. One is enough.")}</span><br />
          <button type="button" className="link" onClick={backToWriting}>{tr("Back to writing")}</button></div>
          : prompt ? <div className="prompt-card"><span className="muted small">{tr("Prompt")}</span><p className="serif">{prompt}</p>
          <button className="link" onClick={() => setPrompt(JOURNAL_PROMPTS[(JOURNAL_PROMPTS.indexOf(prompt) + 1) % JOURNAL_PROMPTS.length])}>{tr("Another prompt")}</button>
          <button className="link" onClick={() => setPrompt('')}> {tr("· Free write")}</button>
          {canGood && <button type="button" className="link" onClick={() => setGood(true)}> · {GOOD_THINGS}</button>}</div>
          : <div>
            {canGood && <button type="button" className="link" onClick={() => setGood(true)}>{GOOD_THINGS}</button>}</div>}
        {entry && <Reflect entry={entry} />}
        {!entry && !good && !prompt && <JournalPrompt mood={mood} text={text} setText={setText} />}
        {good ? <div className="j-good">
          {lines.map((l, i) => <label key={i}><span aria-hidden="true">{i + 1}.</span>
            <input value={l} autoFocus={i === 0} aria-label={tr("Good thing {v1}", { v1: i + 1 })} placeholder={['Something that went well', 'Someone you appreciate', 'A small pleasure'][i]}
              onChange={e => setLines(ls => ls.map((x, j) => j === i ? e.target.value : x))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest('.j-good').querySelectorAll('input')[i + 1]?.focus() } }} /></label>)}
        </div>
          : <textarea className="journal-text" autoFocus={!entry} value={text} onChange={e => setText(e.target.value)} placeholder={tr("Write freely. Nobody else will read this.")} rows={10} />}
        <div className="btn-row">
          {entry && <button className="danger" aria-label={tr("Delete entry")} onClick={async () => { if (await confirm({ title: 'Delete this entry?', danger: true, ok: 'Delete' })) { removeJournal(entry.id); onClose() } }}><Icon name="trash" size={18} /></button>}
          <button className="primary grow" onClick={save}>{tr("Save")}</button>
        </div>
      </div>
    </Sheet>
  )
}

/** Month picker: one month at a time (or all), plus the on-device "Summarise my month" */
function MonthSheet({ journal, todayKey, months, month, pick, onClose }) {
  const ai = useLocalAI()
  const { text, busy, run, stop } = useCoachAnswer()
  const last = useMemo(() => recent(journal, todayKey), [journal, todayKey])
  const choose = m => { pick(m); onClose() }
  return (
    <Sheet title={tr("Month")} onClose={onClose}>
      <div className="chips wrap j-months" role="group" aria-label={tr("Show entries from")}>
        <button type="button" className={`chip ${!month ? 'on' : ''}`} aria-pressed={!month} onClick={() => choose(null)}>{tr("All months")}</button>
        {months.map(m => <button key={m} type="button" className={`chip ${month === m ? 'on' : ''}`} aria-pressed={month === m} onClick={() => choose(m)}>{fmtMonth(m)}</button>)}
      </div>
      {ai.ready && last.length >= MIN_ENTRIES && <div className="ai-card j-sum">
        <div className="row-between"><b><span className="ai-orb sm"><Icon name="sparkle" size={14} /></span> {tr("Last 30 days")}</b>
          {busy ? <button type="button" className="link" onClick={stop}>{tr("Stop")}</button> : <button type="button" className="link" onClick={() => run(() => monthPrompt(last))}>{tr("Summarise my month")}</button>}</div>
        {(busy || text) && <p className="ai-text j-summary">{text}{busy && <span className="caret" />}</p>}
      </div>}
    </Sheet>
  )
}

const PAGE = 20
const FIRST_SCREEN = 8 // previews visible without scrolling; the look-back card never repeats one of them
const NO_FILTER = { q: '', mood: null, month: null, theme: null }

export default function Journal() {
  const { journal } = useData()
  const [sheet, setSheet] = useState(null)
  const [picking, setPicking] = useState(false)
  const [f, setF] = useState(NO_FILTER)
  const [limit, setLimit] = useState(PAGE)
  const filter = patch => { setF(x => ({ ...x, ...patch })); setLimit(PAGE) }
  const todayKey = dayKey()
  const many = journal.length > 3
  const sorted = useMemo(() => [...journal].sort((a, b) => b.ts - a.ts), [journal])
  const list = useMemo(() => {
    if (!many) return sorted
    const r = filterEntries(sorted, f)
    return f.theme ? r.filter(j => entryHasTheme(j, f.theme)) : r
  }, [sorted, many, f])
  const months = useMemo(() => entryMonths(journal), [journal])
  const chips = useMemo(() => themeChips(journal, todayKey), [journal, todayKey])
  const otd = useMemo(() => onThisDay(journal, todayKey, FIRST_SCREEN)[0], [journal, todayKey])
  const filtering = many && !!(f.q.trim() || f.mood || f.month || f.theme)
  const { items, more } = page(list, limit)
  const today = journal.some(j => j.date === todayKey)
  const mood = m => MOODS[m - 1]
  return (
    <div>
      <button type="button" className="card write-card" onClick={() => setSheet({ isNew: true })}>
        <span className="write-icon" aria-hidden="true">✍️</span>
        <div className="grow"><b>{today ? tr("Add another entry") : tr("Write today’s entry")}</b>
          <div className="muted small">{journalStatsLine(journal, todayKey) || JOURNAL_PROMPTS[Number(todayKey.replaceAll('-', '')) % JOURNAL_PROMPTS.length]}</div></div>
        <Icon name="chevron" />
      </button>
      {!journal.length && <p className="muted small j-hello">{tr("A few lines a day is enough. Entries stay on this phone.")}</p>}
      {otd && !filtering && <button type="button" className="card j-otd" onClick={() => setSheet(otd.entry)}>
        <div className="j-head"><span className="j-otd-label">{otd.label}</span><span className="muted small">{fmtDay(otd.entry.date)}{otd.entry.mood ? ` · ${mood(otd.entry.mood)[0]}` : ''}</span></div>
        <p className="j-line">{firstLine(otd.entry.text)}</p>
      </button>}
      {many && <>
        <input className="search" type="search" value={f.q} onChange={e => filter({ q: e.target.value })} placeholder={tr("Search entries")} aria-label={tr("Search entries")} />
        <div className="chips j-filter" role="group" aria-label={tr("Filter entries")}>
          <button type="button" className={`chip small-chip j-month ${f.month ? 'on' : ''}`} aria-haspopup="dialog" onClick={() => setPicking(true)}>{f.month ? fmtMonth(f.month) : tr("Month")} <span aria-hidden="true">▾</span></button>
          {MOODS.map(([emoji, label], i) => <button key={label} type="button" className={`chip small-chip ${f.mood === i + 1 ? 'on' : ''}`} aria-pressed={f.mood === i + 1} aria-label={label} title={label} onClick={() => filter({ mood: f.mood === i + 1 ? null : i + 1 })}>{emoji}</button>)}
          {chips.map(t => <button key={t.word} type="button" className={`chip small-chip j-theme tone-${moodTone(t.mood)} ${f.theme === t.word ? 'on' : ''}`} aria-pressed={f.theme === t.word}
            title={t.mood ? tr("Average mood {v1} of 5", { v1: t.mood.toFixed(1) }) : tr("No mood logged")} onClick={() => filter({ theme: f.theme === t.word ? null : t.word })}>{t.word}</button>)}
        </div>
      </>}
      {filtering && !list.length && <Empty icon="search" title={tr("Nothing matches")} text={tr("Try another word or fewer filters.")}
        action={<button type="button" className="ghost j-clear" onClick={() => filter(NO_FILTER)}>{tr("Clear filters")}</button>} />}
      {!!items.length && <div className="journal-list">
        {items.map(j => (
          <button type="button" key={j.id} className="card journal-item" onClick={() => setSheet(j)}>
            <div className="j-head"><b>{fmtDay(j.date)}</b>{j.mood && <span role="img" aria-label={mood(j.mood)[1]}>{mood(j.mood)[0]}</span>}</div>
            <p className="j-line">{firstLine(j.text)}</p>
          </button>
        ))}
      </div>}
      {more > 0 && <button type="button" className="ghost j-more" onClick={() => setLimit(l => l + PAGE)}>{tr("Show {more} more", { more })}</button>}
      {picking && <MonthSheet journal={journal} todayKey={todayKey} months={months} month={f.month} pick={m => filter({ month: m })} onClose={() => setPicking(false)} />}
      {sheet && <JournalSheet entry={sheet.isNew ? null : journal.find(j => j.id === sheet.id) || sheet} onClose={() => setSheet(null)} />}
    </div>
  )
}
