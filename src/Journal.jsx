import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { JOURNAL_PROMPTS, MOODS } from './content.js'
import { dayKey, parseKey } from './store.js'
import { Empty, Sheet } from './ui.jsx'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'

export function JournalSheet({ entry, onClose }) {
  const { addJournal, updateJournal, removeJournal, moods } = useData()
  const { confirm } = useUX()
  const [prompt, setPrompt] = useState(entry?.prompt ?? JOURNAL_PROMPTS[Math.floor(Date.now() / 864e5) % JOURNAL_PROMPTS.length])
  const [text, setText] = useState(entry?.text || '')
  const save = () => {
    if (!text.trim()) return onClose()
    entry ? updateJournal(entry.id, { prompt, text: text.trim() }) : addJournal({ prompt, text: text.trim(), mood: moods[dayKey()] || null })
    onClose()
  }
  return (
    <Sheet title={entry ? 'Journal entry' : 'New entry'} onClose={save} tall>
      <div className="form">
        {prompt ? <div className="prompt-card"><span className="muted small">Prompt</span><p className="serif">{prompt}</p>
          <button className="link" onClick={() => setPrompt(JOURNAL_PROMPTS[(JOURNAL_PROMPTS.indexOf(prompt) + 1) % JOURNAL_PROMPTS.length])}>Another prompt</button>
          <button className="link" onClick={() => setPrompt('')}> · Free write</button></div>
          : <button className="link" onClick={() => setPrompt(JOURNAL_PROMPTS[0])}>Use a prompt</button>}
        <textarea className="journal-text" autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Write freely. Nobody else will read this." rows={10} />
        <div className="btn-row">
          {entry && <button className="danger" onClick={async () => { if (await confirm({ title: 'Delete this entry?', danger: true, ok: 'Delete' })) { removeJournal(entry.id); onClose() } }}><Icon name="trash" size={18} /></button>}
          <button className="primary grow" onClick={save}>Save</button>
        </div>
      </div>
    </Sheet>
  )
}

export default function Journal() {
  const { journal } = useData()
  const [sheet, setSheet] = useState(null)
  const [q, setQ] = useState('')
  const list = useMemo(() => [...journal].sort((a, b) => b.ts - a.ts).filter(j => !q || (j.text + ' ' + (j.prompt || '')).toLowerCase().includes(q.toLowerCase())), [journal, q])
  const today = journal.filter(j => j.date === dayKey()).length
  return (
    <div>
      <button className="card write-card" onClick={() => setSheet({ isNew: true })}>
        <span className="write-icon">✍️</span>
        <div className="grow"><b>{today ? 'Add another entry' : 'Write today’s entry'}</b><div className="muted small">{JOURNAL_PROMPTS[Math.floor(Date.now() / 864e5) % JOURNAL_PROMPTS.length]}</div></div>
        <Icon name="chevron" />
      </button>
      {journal.length > 3 && <input className="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search entries" />}
      {list.length === 0 && <Empty emoji="📓" title={q ? 'No matches' : 'Your journal is empty'} text="A few lines a day builds self-awareness. Entries stay on this device." />}
      <div className="journal-list">
        {list.map(j => (
          <button key={j.id} className="card journal-item" onClick={() => setSheet(j)}>
            <div className="j-head"><b>{parseKey(j.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</b>{j.mood && <span>{MOODS[j.mood - 1][0]}</span>}</div>
            {j.prompt && <div className="muted small">{j.prompt}</div>}
            <p>{j.text.length > 180 ? j.text.slice(0, 180) + '…' : j.text}</p>
          </button>
        ))}
      </div>
      {sheet && <JournalSheet entry={sheet.isNew ? null : sheet} onClose={() => setSheet(null)} />}
    </div>
  )
}
