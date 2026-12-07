// "Plan my day": type how the day should go, see it as a timed plan, apply it in one tap (Undo reverts all).
// Parsing is dayPlanParse.js, placement and patches dumpPlan.js. The rule plan shows at once; when the on-device
// model is ready it refines the same things in the background (planWords.js) and quietly replaces the plan.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { Sheet, Segmented } from './ui.jsx'
import { parseDayPlan } from './dayPlanParse.js'
import { placeDay, planPatches, scheduleAllItems, nudgeItems } from './dumpPlan.js'
import { aiItems } from './planWords.js'
import { agendaFor, fmtMins, hmOf, unscheduled } from './agenda.js'
import { fmtDay, fmtTime, keyOf, plusDays } from './taskDates.js'
import { useLocalAI } from './ai.js'
import { localAI } from './native.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const EXAMPLE = 'e.g. gym at 7, report till lunch, call mum after work and maybe read before bed'
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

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
  const [refined, setRefined] = useState(null) // { text, day, items } from the on-device model
  const touched = useRef(false) // a nudge or removal: the model no longer replaces the plan
  const focusLen = settings.focusLen || 25
  const tasksNow = useRef(tasks)
  tasksNow.current = tasks

  // the model's turn: after typing settles (at once for the words you came in with), never blocking the sheet.
  // The model loads first, so the time limit only counts the answer and a closed sheet never starts one
  const warm = useRef(null)
  useEffect(() => {
    if (!ai.ready || !text.trim()) return
    warm.current ??= localAI.warmUp()
    let live = true, running = false
    const id = setTimeout(async () => {
      await warm.current
      if (!live) return
      running = true
      const items = await aiItems(text, { generate: p => localAI.generate(p), stop: () => localAI.stop(), now, day, tasks: tasksNow.current })
      running = false
      if (live && items && !touched.current) setRefined({ text, day, items })
    }, text === initialText ? 0 : 1200)
    return () => { live = false; clearTimeout(id); if (running) localAI.stop() }
  }, [ai.ready, text, day, now, initialText])
  const isRefined = refined?.text === text && refined.day === day

  const open = useMemo(() => unscheduled(tasks, day), [tasks, day])
  const items = useMemo(() => {
    const typed = isRefined ? refined.items : parseDayPlan(text, { tasks, now })
    const taken = new Set(typed.map(i => i.taskId).filter(Boolean))
    const list = all ? [...typed, ...scheduleAllItems(tasks, day).filter(i => !taken.has(i.taskId))] : typed
    return list.filter(i => !edits[i.key]?.gone).map(i => (edits[i.key]?.at ? { ...i, at: edits[i.key].at } : i))
  }, [text, all, tasks, day, now, edits, isRefined, refined])
  const plan = useMemo(() => placeDay(items, { tasks, focus, sessions, day, now, focusLen }), [items, tasks, focus, sessions, day, now, focusLen])
  // what's already on the day, shown quietly between the new blocks
  const mine = new Set(items.map(i => i.taskId).filter(Boolean))
  const fixed = useMemo(() => agendaFor({ tasks, focus, sessions, today: day, focusLen, now: +now }).filter(i => i.kind === 'task' && !mine.has(i.id) && !i.past), [tasks, focus, sessions, day, focusLen, now, items]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = [...plan.blocks.map(b => ({ ...b, mine: true })), ...fixed.map(i => ({ key: 'x' + i.id, title: i.title, start: i.start, dur: Math.round((i.end - i.start) / 60000) }))].sort((a, b) => a.start - b.start)
  const count = plan.blocks.length + plan.later.length + plan.unplaced.filter(i => !i.taskId).length

  const edit = (key, e) => { touched.current = true; setEdits(x => ({ ...x, [key]: e })); haptic(8) }
  const nudge = (key, d) => edit(key, { at: nudgeItems(items, plan.blocks, key, d).find(i => i.key === key).at })
  const remove = key => { edit(key, { gone: true }); setSel(null) }
  const changeText = v => { setText(v); setEdits({}); setSel(null); touched.current = false }

  const apply = () => {
    const { add, update } = planPatches(plan, tasks, day)
    const snaps = update.map(u => tasks.find(t => t.id === u.id)).filter(Boolean)
    const added = [...add].reverse().map(t => addTask(t)) // addTask prepends: the first ends on top
    update.forEach(u => updateTask(u.id, u.patch))
    haptic(14)
    toast(tr("Planned {v1}", { v1: plural(count, 'thing') }), { icon: '🗓️', action: { label: 'Undo', onClick: () => { added.forEach(t => removeTask(t.id)); restoreTasks(snaps) } } })
    onApplied?.()
    onClose()
  }

  const hasPlan = count > 0
  return (
    <Sheet title={day === today ? tr("Plan my day") : tr("Plan tomorrow")} onClose={onClose} tall>
      <Segmented options={[today, tomorrow]} value={day} onChange={d => { setDay(d); setEdits({}); setSel(null); touched.current = false }} render={d => (d === today ? 'Today' : 'Tomorrow')} />
      <textarea className="dp-text" value={text} onChange={e => changeText(e.target.value)} rows={Math.min(6, Math.max(3, Math.ceil(text.length / 36)))} autoFocus={!initialText}
        placeholder={EXAMPLE} aria-label={tr("How should your day go?")} maxLength={2000} />
      {open.length > 0 && <button type="button" className={`chip small-chip dp-all ${all ? 'on' : ''}`} aria-pressed={all} onClick={() => { setAll(a => !a); haptic(8) }}>
        <Icon name={all ? 'check' : 'list'} size={14} />{all ? tr("Scheduling {v1}", { v1: plural(open.length, 'open task') }) : tr("Schedule all {v1}", { v1: plural(open.length, 'open task') })}
      </button>}

      {!hasPlan && <p className="muted small dp-empty">{open.length ? tr("Type a few things, or schedule your open tasks.") : tr("Write it like you’d say it: times, lengths and “after lunch” all work.")}</p>}

      {isRefined && hasPlan && <p className="small muted dp-refined"><Icon name="sparkle" size={12} />{tr("Refined")}</p>}
      {rows.length > 0 && hasPlan && <ol className="dp-tl" aria-label={tr("Your plan")}>
        {rows.map(r => r.mine ? (
          <li key={r.key} className={`dp-row ${sel === r.key ? 'sel' : ''}`}>
            <button type="button" className="dp-block" aria-expanded={sel === r.key} onClick={() => setSel(s => (s === r.key ? null : r.key))}>
              <span className="dp-time">{fmtTime(r.at)}</span>
              <span className="dp-what"><span className="dp-title">{r.title}</span>
                <span className="small muted">{fmtMins(r.dur)}{r.taskId ? tr(" · your task") : ''}</span>
                {r.clash && <span className="small dp-clash">{tr("Overlaps {r_clash}", { r_clash: r.clash })}</span>}</span>
            </button>
            {sel === r.key && <div className="dp-tools" role="group" aria-label={tr("Adjust {r_title}", { r_title: r.title })}>
              <button type="button" className="ghost small-btn" onClick={() => nudge(r.key, -15)} aria-label={tr("15 minutes earlier")}>{tr("−15 min")}</button>
              <button type="button" className="ghost small-btn" onClick={() => nudge(r.key, 15)} aria-label={tr("15 minutes later")}>{tr("+15 min")}</button>
              <button type="button" className="ghost small-btn dp-rm" onClick={() => remove(r.key)} aria-label={tr("Remove {r_title}", { r_title: r.title })}><Icon name="trash" size={16} /></button>
            </div>}
          </li>
        ) : (
          <li key={r.key} className="dp-row dp-fixed"><span className="dp-time">{fmtTime(hmOf(r.start))}</span>
            <span className="dp-what"><span className="dp-title">{r.title}</span><span className="small muted">{tr("Already planned · {v1}", { v1: fmtMins(r.dur) })}</span></span></li>
        ))}
      </ol>}

      {plan.unplaced.length > 0 && <p className="small muted dp-note">{tr("No room left")} {day === today ? tr("today") : tr("tomorrow")}: {plan.unplaced.map(i => i.title).join(', ')}. {plan.unplaced.some(i => !i.taskId) ? tr("Added without a time.") : ''}</p>}
      {plan.later.length > 0 && <p className="small muted dp-note">{tr("Another day:")} {plan.later.map(i => `${i.title} (${fmtDay(i.due, today)}${i.at ? ' ' + fmtTime(i.at) : ''})`).join(', ')}</p>}

      {hasPlan && <div className="btn-row dp-foot">
        <button type="button" className="primary grow" onClick={apply}>{tr("Plan")} {plural(count, 'thing')}</button>
      </div>}
    </Sheet>
  )
}
