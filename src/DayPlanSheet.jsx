// "Plan my day": type how the day should go, see it as a timed plan, apply it in one tap (Undo reverts all).
// Parsing is dayPlanParse.js, placement and patches dumpPlan.js; the on-device model may only re-time blocks.
import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { Sheet, Segmented } from './ui.jsx'
import { parseDayPlan } from './dayPlanParse.js'
import { placeDay, planPatches, scheduleAllItems, nudgeItems, tidyPrompt, mergeTidy } from './dumpPlan.js'
import { agendaFor, fmtMins, hmOf, unscheduled } from './agenda.js'
import { fmtDay, fmtTime, keyOf, plusDays } from './taskDates.js'
import { useLocalAI } from './ai.js'
import { localAI } from './native.js'
import Icon from './Icon.jsx'

const EXAMPLE = 'e.g. gym at 7, 2h on the report this morning, call mum after lunch, groceries, read before bed'
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Today's entry point (one-line mount in Home.jsx) */
export function PlanDayEntry() {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="card dp-entry" onClick={() => setOpen(true)}>
      <Icon name="calendar" size={20} />
      <span className="grow"><b>Plan my day</b><span className="muted small block">Say how it should go, get a timed plan</span></span>
      <Icon name="chevron" size={18} />
    </button>
    {open && <DayPlanSheet onClose={() => setOpen(false)} />}
  </>
}

export default function DayPlanSheet({ initialText = '', onClose, onApplied }) {
  const { tasks, focus, sessions, settings, addTask, updateTask, removeTask, restoreTasks } = useData()
  const { toast } = useUX()
  const ai = useLocalAI()
  const [now] = useState(() => new Date())
  const today = keyOf(now), tomorrow = plusDays(today, 1)
  const [day, setDay] = useState(now.getHours() >= 20 ? tomorrow : today)
  const [text, setText] = useState(initialText)
  const [all, setAll] = useState(false)
  const [edits, setEdits] = useState({}) // key -> { at } or { gone: true }
  const [sel, setSel] = useState(null)
  const [busyAI, setBusyAI] = useState(false)
  const focusLen = settings.focusLen || 25

  const open = useMemo(() => unscheduled(tasks, day), [tasks, day])
  const items = useMemo(() => {
    const typed = parseDayPlan(text, { tasks, now })
    const taken = new Set(typed.map(i => i.taskId).filter(Boolean))
    const list = all ? [...typed, ...scheduleAllItems(tasks, day).filter(i => !taken.has(i.taskId))] : typed
    return list.filter(i => !edits[i.key]?.gone).map(i => (edits[i.key]?.at ? { ...i, at: edits[i.key].at } : i))
  }, [text, all, tasks, day, now, edits])
  const plan = useMemo(() => placeDay(items, { tasks, focus, sessions, day, now, focusLen }), [items, tasks, focus, sessions, day, now, focusLen])
  // what's already on the day, shown quietly between the new blocks
  const mine = new Set(items.map(i => i.taskId).filter(Boolean))
  const fixed = useMemo(() => agendaFor({ tasks, focus, sessions, today: day, focusLen, now: +now }).filter(i => i.kind === 'task' && !mine.has(i.id) && !i.past), [tasks, focus, sessions, day, focusLen, now, items]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = [...plan.blocks.map(b => ({ ...b, mine: true })), ...fixed.map(i => ({ key: 'x' + i.id, title: i.title, start: i.start, dur: Math.round((i.end - i.start) / 60000) }))].sort((a, b) => a.start - b.start)
  const count = plan.blocks.length + plan.later.length + plan.unplaced.filter(i => !i.taskId).length

  const edit = (key, e) => { setEdits(x => ({ ...x, [key]: e })); haptic(8) }
  const nudge = (key, d) => edit(key, { at: nudgeItems(items, plan.blocks, key, d).find(i => i.key === key).at })
  const remove = key => { edit(key, { gone: true }); setSel(null) }
  const changeText = v => { setText(v); setEdits({}); setSel(null) }

  const apply = () => {
    const { add, update } = planPatches(plan, tasks, day)
    const snaps = update.map(u => tasks.find(t => t.id === u.id)).filter(Boolean)
    const added = [...add].reverse().map(t => addTask(t)) // addTask prepends: the first ends on top
    update.forEach(u => updateTask(u.id, u.patch))
    haptic(14)
    toast(`Planned ${plural(count, 'thing')}`, { icon: '🗓️', action: { label: 'Undo', onClick: () => { added.forEach(t => removeTask(t.id)); restoreTasks(snaps) } } })
    onApplied?.()
    onClose()
  }
  const tidy = async () => {
    setBusyAI(true)
    try {
      const p = tidyPrompt(plan.blocks)
      const out = await localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature, maxChars: p.maxChars })
      const at = mergeTidy(plan.blocks, out)
      if (at) { setEdits(x => ({ ...x, ...Object.fromEntries(Object.entries(at).map(([k, v]) => [k, { at: v }])) })); toast('Tidied your plan') }
      else toast('Your plan already flows well')
    } catch { toast('The coach is busy. Try again in a moment.') }
    setBusyAI(false)
  }

  const hasPlan = count > 0
  return (
    <Sheet title={day === today ? 'Plan my day' : 'Plan tomorrow'} onClose={onClose} tall>
      <Segmented options={[today, tomorrow]} value={day} onChange={d => { setDay(d); setEdits({}); setSel(null) }} render={d => (d === today ? 'Today' : 'Tomorrow')} />
      <textarea className="dp-text" value={text} onChange={e => changeText(e.target.value)} rows={Math.min(6, Math.max(3, Math.ceil(text.length / 36)))} autoFocus={!initialText}
        placeholder={EXAMPLE} aria-label="How should your day go?" maxLength={2000} />
      {open.length > 0 && <button type="button" className={`chip small-chip dp-all ${all ? 'on' : ''}`} aria-pressed={all} onClick={() => { setAll(a => !a); haptic(8) }}>
        <Icon name={all ? 'check' : 'list'} size={14} />{all ? `Scheduling ${plural(open.length, 'open task')}` : `Schedule all ${plural(open.length, 'open task')}`}
      </button>}

      {!hasPlan && <p className="muted small dp-empty">{open.length ? 'Type a few things, or schedule your open tasks.' : 'Write it like you’d say it: times, lengths and “after lunch” all work.'}</p>}

      {rows.length > 0 && hasPlan && <ol className="dp-tl" aria-label="Your plan">
        {rows.map(r => r.mine ? (
          <li key={r.key} className={`dp-row ${sel === r.key ? 'sel' : ''}`}>
            <button type="button" className="dp-block" aria-expanded={sel === r.key} onClick={() => setSel(s => (s === r.key ? null : r.key))}>
              <span className="dp-time">{fmtTime(r.at)}</span>
              <span className="dp-what"><span className="dp-title">{r.title}</span>
                <span className="small muted">{fmtMins(r.dur)}{r.taskId ? ' · your task' : ''}</span>
                {r.clash && <span className="small dp-clash">Overlaps {r.clash}</span>}</span>
            </button>
            {sel === r.key && <div className="dp-tools" role="group" aria-label={`Adjust ${r.title}`}>
              <button type="button" className="ghost small-btn" onClick={() => nudge(r.key, -15)} aria-label="15 minutes earlier">−15 min</button>
              <button type="button" className="ghost small-btn" onClick={() => nudge(r.key, 15)} aria-label="15 minutes later">+15 min</button>
              <button type="button" className="ghost small-btn dp-rm" onClick={() => remove(r.key)} aria-label={`Remove ${r.title}`}><Icon name="trash" size={16} /></button>
            </div>}
          </li>
        ) : (
          <li key={r.key} className="dp-row dp-fixed"><span className="dp-time">{fmtTime(hmOf(r.start))}</span>
            <span className="dp-what"><span className="dp-title">{r.title}</span><span className="small muted">Already planned · {fmtMins(r.dur)}</span></span></li>
        ))}
      </ol>}

      {plan.unplaced.length > 0 && <p className="small muted dp-note">No room left {day === today ? 'today' : 'tomorrow'}: {plan.unplaced.map(i => i.title).join(', ')}. {plan.unplaced.some(i => !i.taskId) ? 'Added without a time.' : ''}</p>}
      {plan.later.length > 0 && <p className="small muted dp-note">Another day: {plan.later.map(i => `${i.title} (${fmtDay(i.due, today)}${i.at ? ' ' + fmtTime(i.at) : ''})`).join(', ')}</p>}

      {hasPlan && <div className="btn-row dp-foot">
        {ai.ready && plan.blocks.length > 1 && <button type="button" className="ghost" onClick={tidy} disabled={busyAI}><Icon name="sparkle" size={16} />{busyAI ? 'Tidying…' : 'Tidy with AI'}</button>}
        <button type="button" className="primary grow" onClick={apply}>Plan {plural(count, 'thing')}</button>
      </div>}
    </Sheet>
  )
}
