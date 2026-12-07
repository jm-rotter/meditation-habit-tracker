import { useMemo, useRef, useState } from 'react'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { uid } from './store.js'
import { Sheet, Toggle } from './ui.jsx'
import { firstOccurrence, fmtDay, keyOf, nextDue, plusDays, repeatLabel } from './taskDates.js'
import { useRoundsByTask, useTaskOps } from './taskHooks.js'
import Icon from './Icon.jsx'
import { learned } from './taskEstimate.js'
import { fmtMins } from './agenda.js'
import { tr } from './i18n.js'

const REPEATS = [[null, 'Never'], ['day', 'Daily'], ['weekday', 'Weekdays'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']]
const UNITS = { day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'] } // repeats that can step by n
const MAX_N = 12
const WD = [1, 2, 3, 4, 5, 6, 0] // Monday first
const wdName = d => new Date(2026, 10, 1 + d).toLocaleDateString(undefined, { weekday: 'narrow' }) // 1 Nov 2026 is a Sunday
const norm = v => (v == null || v === '' || v === 0 || (Array.isArray(v) && !v.length) ? null : JSON.stringify(v))
const nextMonday = today => { let k = plusDays(today, 1); while (new Date(k + 'T12:00').getDay() !== 1) k = plusDays(k, 1); return k }

/** full task editor. `task` = existing task, or null with `preset` for a new one. Edits save when the sheet closes. */
export default function TaskEditor({ task, preset, onClose }) {
  const { tasks, focus, addTask, updateTask } = useData()
  const ops = useTaskOps()
  const rounds = useRoundsByTask()[task?.id] || 0
  const today = keyOf()
  const isNew = !task
  const [d, setD] = useState(() => ({ title: '', notes: '', urgent: false, important: false, due: null, time: null, repeat: null, subtasks: [], tags: [], today: null, est: 0, ...preset, ...task }))
  const [sub, setSub] = useState('')
  const [tag, setTag] = useState('')
  const subRef = useRef(null)
  const set = p => setD(x => ({ ...x, ...p }))
  const q = quadrantOf(d)
  const allTags = useMemo(() => [...new Set([...tasks.flatMap(t => t.tags || []), ...d.tags])].sort(), [tasks, d.tags])
  const learnt = useMemo(() => learned(d, { focus, tasks }), [d.title, d.tags, d.repeat, focus, tasks]) // eslint-disable-line react-hooks/exhaustive-deps
  const auto = !d.done && !d.est && !(Number(d.mins) > 0) && learnt // no estimate typed: plans use the learned length

  const clean = () => {
    const out = { ...d, title: d.title.trim(), notes: d.notes?.trim() || '', subtasks: d.subtasks.filter(s => s.title.trim()) }
    if (!out.due) { out.time = null; out.repeat = null }
    return out
  }
  const save = () => {
    const out = clean()
    if (!out.title) return false
    if (isNew) addTask(out)
    else if (Object.keys(out).some(k => norm(out[k]) !== norm(task[k]))) updateTask(task.id, out)
    return true
  }
  const close = () => { if (!isNew) save(); onClose() }
  const setDue = due => set(due ? { due, ...(d.repeat?.every === 'week' && d.repeat.days?.length === 1 ? { repeat: { ...d.repeat, days: [new Date(due + 'T12:00').getDay()] } } : {}) } : { due: null, time: null, repeat: null })
  const setRepeat = every => {
    if (!every) return set({ repeat: null })
    const n = UNITS[every] && d.repeat?.n > 1 ? d.repeat.n : 1 // "every 2" survives a switch between days/weeks/months
    const repeat = { every, ...(n > 1 ? { n } : {}), ...(every === 'week' ? { days: [new Date((d.due || today) + 'T12:00').getDay()] } : {}) }
    set({ repeat, due: d.due || firstOccurrence(repeat, today) })
  }
  const nOf = Math.max(1, d.repeat?.n | 0)
  const setN = n => { const { n: _, ...r } = d.repeat; set({ repeat: n > 1 ? { ...r, n } : r }) } // n = 1 is stored without n
  const toggleDay = wd => {
    const days = d.repeat.days?.includes(wd) ? d.repeat.days.filter(x => x !== wd) : [...(d.repeat.days || []), wd].sort()
    if (days.length) set({ repeat: { ...d.repeat, days } })
  }
  const addSub = () => { if (!sub.trim()) return; set({ subtasks: [...d.subtasks, { id: uid(), title: sub.trim(), done: false }] }); setSub(''); subRef.current?.focus() }
  const addTag = () => { const x = tag.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-'); if (x && !d.tags.includes(x)) set({ tags: [...d.tags, x] }); setTag('') }
  const quick = [['Today', today], ['Tomorrow', plusDays(today, 1)], ['Next week', nextMonday(today)], ['None', null]]
  const plannedToday = d.today && d.today <= today

  return (
    <Sheet title={isNew ? tr("New task") : tr("Task")} onClose={close}>
      <div className="form editor">
        <input className="ed-title" autoFocus={isNew} value={d.title} onChange={e => set({ title: e.target.value })} placeholder={tr("What needs doing?")} maxLength={200} aria-label={tr("Title")}
          onKeyDown={e => { if (e.key === 'Enter' && isNew && save()) onClose() }} />
        <textarea className="ed-notes" value={d.notes || ''} onChange={e => set({ notes: e.target.value })} placeholder={tr("Notes")} rows={Math.min(8, Math.max(2, (d.notes || '').split('\n').length))} aria-label={tr("Notes")} />

        <div className="ed-sec">
          <div className="ed-label"><Icon name="calendar" size={16} /> {tr("When")}</div>
          <div className="chips wrap">
            {quick.map(([l, k]) => <button type="button" key={l} className={`chip small-chip ${d.due === k ? 'on' : ''}`} onClick={() => setDue(k)}>{l}</button>)}
          </div>
          <div className="ed-when">
            <label className="ed-field"><span>{tr("Date")}</span><input type="date" value={d.due || ''} onChange={e => setDue(e.target.value || null)} /></label>
            <label className={`ed-field ${d.due ? '' : 'off'}`}><span>{tr("Time")}</span><input type="time" value={d.time || ''} disabled={!d.due} onChange={e => set({ time: e.target.value || null })} /></label>
            {d.time && <button type="button" className="icon-btn sm" onClick={() => set({ time: null })} aria-label={tr("Clear time")}><Icon name="x" size={16} /></button>}
          </div>
          {d.due && <div className="muted small">{d.due < today ? tr("Overdue · ") : ''}{fmtDay(d.due, today, { long: true })}{d.time ? '' : tr(" · no time")}</div>}
          <div className="row-between"><div><strong>{tr("Plan for today")}</strong><div className="muted small">{tr("Shows in Today’s list")}</div></div><Toggle on={!!plannedToday} onChange={v => set({ today: v ? today : null })} label={tr("Plan for today")} /></div>
        </div>

        <div className="ed-sec">
          <div className="ed-label"><Icon name="repeat" size={16} /> {tr("Repeat")}{d.repeat && <span className="muted"> · {repeatLabel(d.repeat)}</span>}</div>
          <div className="chips wrap">
            {REPEATS.map(([k, l]) => <button type="button" key={l} className={`chip small-chip ${(d.repeat?.every || null) === k ? 'on' : ''}`} onClick={() => setRepeat(k)}>{l}</button>)}
          </div>
          {UNITS[d.repeat?.every] && (
            <div className="ed-every" role="group" aria-label={tr("Repeat interval")}>
              <span>{tr("Every")}</span>
              <div className="stepper">
                <button type="button" onClick={() => setN(Math.max(1, nOf - 1))} aria-label={tr("Fewer")} disabled={nOf <= 1}>−</button>
                <b aria-live="polite">{nOf}</b>
                <button type="button" onClick={() => setN(Math.min(MAX_N, nOf + 1))} aria-label={tr("More")} disabled={nOf >= MAX_N}>+</button>
              </div>
              <span>{UNITS[d.repeat.every][nOf > 1 ? 1 : 0]}{d.repeat.every === 'week' ? tr(" on") : ''}</span>
            </div>
          )}
          {d.repeat?.every === 'week' && (
            <div className="ed-days" role="group" aria-label={tr("Repeat on")}>
              {WD.map(wd => <button type="button" key={wd} className={d.repeat.days?.includes(wd) ? 'on' : ''} aria-pressed={!!d.repeat.days?.includes(wd)} onClick={() => toggleDay(wd)}
                aria-label={new Date(2026, 10, 1 + wd).toLocaleDateString(undefined, { weekday: 'long' })}>{wdName(wd)}</button>)}
            </div>
          )}
          {d.repeat && <div className="muted small">{tr("When you complete it, it comes back on the next date")}{d.due ? ` (${fmtDay(nextDue(d.repeat, d.due, today), today, { long: true })})` : ''}.</div>}
        </div>

        <div className="ed-sec">
          <div className="ed-label"><Icon name="grid" size={16} /> {tr("Priority")}</div>
          <div className="row-between"><div><strong>{tr("Urgent")}</strong><div className="muted small">{tr("Needs attention soon")}</div></div><Toggle on={d.urgent} onChange={v => set({ urgent: v })} label={tr("Urgent")} /></div>
          <div className="row-between"><div><strong>{tr("Important")}</strong><div className="muted small">{tr("Moves you toward your goals")}</div></div><Toggle on={d.important} onChange={v => set({ important: v })} label={tr("Important")} /></div>
          <div className={`q-preview q-${q}`}>{tr("Goes to:")} <b>{QUADRANTS[q].title}</b> <span>{QUADRANTS[q].hint}</span></div>
        </div>

        <div className="ed-sec">
          <div className="ed-label"><Icon name="list" size={16} /> {tr("Steps")}{d.subtasks.length > 0 && <span className="muted"> · {d.subtasks.filter(s => s.done).length}/{d.subtasks.length}</span>}</div>
          {d.subtasks.map(s => (
            <div key={s.id} className={`ed-sub ${s.done ? 'done' : ''}`}>
              <button type="button" className={`tcheck sm ${s.done ? 'on' : ''}`} onClick={() => set({ subtasks: d.subtasks.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)) })} aria-label={`${s.done ? 'Untick' : 'Tick'} ${s.title}`} aria-pressed={s.done}><Icon name="check" size={11} stroke={3.2} /></button>
              <input value={s.title} onChange={e => set({ subtasks: d.subtasks.map(x => (x.id === s.id ? { ...x, title: e.target.value } : x)) })} aria-label={tr("Step")} />
              <button type="button" className="icon-btn sm" onClick={() => set({ subtasks: d.subtasks.filter(x => x.id !== s.id) })} aria-label={tr("Delete step {s_title}", { s_title: s.title })}><Icon name="x" size={15} /></button>
            </div>
          ))}
          <div className="ed-sub add">
            <Icon name="plus" size={16} />
            <input ref={subRef} value={sub} onChange={e => setSub(e.target.value)} placeholder={tr("Add a step")} aria-label={tr("Add a step")} enterKeyHint="done"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub() } }} onBlur={addSub} />
          </div>
        </div>

        <div className="ed-sec">
          <div className="ed-label"><Icon name="target" size={16} /> {tr("Focus estimate")}</div>
          <div className="row-between">
            <div className="muted small">{auto ? <><span className="ld-nobr">{tr("About {v1}", { v1: fmtMins(auto.mins) })}{auto.left ? tr(" left") : ''}</span> · <span className="ld-nobr">{tr("learned from {auto_n}", { auto_n: auto.n })} {auto.from === 'own' ? tr("past times") : tr("similar")}</span></> : rounds ? tr("{rounds} round{v1} done so far", { rounds, v1: rounds > 1 ? 's' : '' }) : tr("How many focus rounds will it take?")}</div>
            <div className="stepper">
              <button type="button" onClick={() => set({ est: Math.max(0, (d.est || 0) - 1) })} aria-label={tr("Fewer rounds")} disabled={!d.est}>−</button>
              <b aria-live="polite">{d.est || '–'}</b>
              <button type="button" onClick={() => set({ est: Math.min(20, (d.est || 0) + 1) })} aria-label={tr("More rounds")}>+</button>
            </div>
          </div>
        </div>

        <div className="ed-sec">
          <div className="ed-label">{tr("# Tags")}</div>
          <div className="chips wrap">
            {allTags.map(x => <button type="button" key={x} className={`chip small-chip ${d.tags.includes(x) ? 'on' : ''}`} aria-pressed={d.tags.includes(x)} onClick={() => set({ tags: d.tags.includes(x) ? d.tags.filter(y => y !== x) : [...d.tags, x] })}>#{x}</button>)}
            <input className="tag-input" value={tag} onChange={e => setTag(e.target.value)} placeholder={tr("+ tag")} aria-label={tr("New tag")} maxLength={24}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ',' || e.key === ' ') { e.preventDefault(); addTag() } }} onBlur={addTag} />
          </div>
        </div>

        <div className="btn-row">
          {!isNew && <button type="button" className="danger" onClick={() => { ops.remove(task); onClose() }}><Icon name="trash" size={18} /> {tr("Delete")}</button>}
          <button type="button" className="primary grow" onClick={() => { if (save()) onClose() }} disabled={!d.title.trim()}>{isNew ? tr("Add task") : tr("Done")}</button>
        </div>
      </div>
    </Sheet>
  )
}
