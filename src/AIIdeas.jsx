import { useState } from 'react'
import { useData } from './data.jsx'
import { useStored } from './store.js'
import { localAI } from './native.js'
import { parseIdeas, prompts, useLocalAI, wrongScript } from './ai.js'
import { HABIT_COLORS } from './content.js'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'

/** Habit ideas written for you by the on-device coach (shown above the catalog suggestions). */
export default function AIIdeas() {
  const d = useData()
  const ai = useLocalAI()
  const { toast, confirm } = useUX()
  const [ideas, setIdeas] = useStored('ch.aiideas', [])
  const [busy, setBusy] = useState(false)
  const foreign = d.habits.filter(h => wrongScript(h.name))
  const cleanup = async () => {
    if (!(await confirm({ title: `Remove ${foreign.length} habit${foreign.length > 1 ? 's' : ''}?`, body: foreign.map(h => h.name).join(', '), danger: true, ok: 'Remove' }))) return
    foreign.forEach(h => d.removeHabit(h.id)); toast('Removed', { icon: '🧹' })
  }
  const cleanupCard = foreign.length > 0 && <div className="card cleanup-card"><span>🧹</span><div className="grow"><b>Habits in another language</b><div className="muted small">An earlier version of the coach sometimes wrote in Chinese. Remove {foreign.length === 1 ? 'it' : `these ${foreign.length}`}?</div></div><button className="ghost small-btn" onClick={cleanup}>Remove</button></div>
  if (!ai.ready) return cleanupCard || null
  const have = n => d.habits.some(h => h.name.toLowerCase() === n.toLowerCase())
  const list = ideas.filter(x => !have(x.name))

  const generate = async () => {
    setBusy(true)
    try {
      const p = prompts.habitIdeas(d, [...d.habits.map(h => h.name), ...list.map(x => x.name)])
      const out = await localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature, maxChars: 900 })
      const fresh = parseIdeas(out).filter(x => !have(x.name))
      if (!fresh.length) toast('The coach got muddled. Try again.', { icon: '🤔' })
      setIdeas(l => [...fresh.map((x, i) => ({ ...x, id: `${Date.now()}${i}`, color: HABIT_COLORS[(l.length + i) % HABIT_COLORS.length] })), ...l].slice(0, 9))
    } catch (e) { toast(e?.message || 'The coach is unavailable right now', { icon: '⚠️' }) }
    setBusy(false)
  }
  const add = x => { d.addHabit({ name: x.name, icon: x.icon, color: x.color, auto: null, source: 'ai' }); setIdeas(l => l.filter(y => y.id !== x.id)); toast(`Added “${x.name}”`, { icon: x.icon }) }
  const drop = x => setIdeas(l => l.filter(y => y.id !== x.id))

  return (
    <div className="suggest ai-ideas">
      {cleanupCard}
      <div className="section-row"><h2 className="section"><span className="ai-orb sm">✨</span> From your coach</h2>
        <button className="link" disabled={busy} onClick={generate}>{busy ? 'Thinking…' : list.length ? '↻ New ideas' : 'Get ideas'}</button></div>
      {list.length === 0 && !busy && <button className="card coach-card" onClick={generate}>
        <span className="ai-orb">✨</span><div className="grow"><b>Ideas written for you</b><div className="muted small">Your on-device coach looks at your week and suggests habits that fit you.</div></div><Icon name="chevron" /></button>}
      {(list.length > 0 || busy) && <div className="hscroll">
        {busy && <div className="card idea ai-thinking"><span className="ai-orb" /><b>Thinking about your week…</b><p className="muted small">This takes a few seconds on the phone.</p></div>}
        {list.map(x => (
          <div key={x.id} className="card idea" style={{ '--c': x.color }}>
            <div className="idea-top"><span className="habit-icon">{x.icon}</span>
              <span className="idea-tags"><span className="tag ai">AI</span><button className="icon-btn idea-x" onClick={() => drop(x)} aria-label={`Remove idea ${x.name}`}><Icon name="x" size={16} /></button></span></div>
            <b>{x.name}</b>{x.why && <p className="muted small">{x.why}</p>}
            <button className="ghost" onClick={() => add(x)}><Icon name="plus" size={16} stroke={2.4} /> Add</button>
          </div>
        ))}
      </div>}
    </div>
  )
}
