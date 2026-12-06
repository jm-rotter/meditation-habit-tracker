import { useEffect, useMemo, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { Sheet, Toggle } from './ui.jsx'
import { keyOf, fmtTime, fmtDay, todayOrder } from './taskDates.js'
import { clock } from './timelog.js'
import { agendaFor, nextUp, afterThat, relLabel, freeSlots, unscheduled, taskMinutes, schedulePatch, clashWith, fmtMins, hmOf, isBusy } from './agenda.js'
import { useCalendarEvents } from './calendar.js'
import { autoPlan, applyPatches } from './autoPlan.js'
import { peakWindow } from './focusPeak.js'
import TaskEditor from './TaskEditor.jsx'
import Icon from './Icon.jsx'

const END_HOUR = 22, SHOW_PAST = 2, SHOW_TODO = 3
const KIND = { focus: { icon: 'target', label: 'Focus' }, meditate: { icon: 'lotus', label: 'Meditation' }, event: { icon: 'calendar', label: 'Calendar' } }
const dotColor = i => (i.kind === 'task' ? `var(--q-${quadrantOf(i.task)})` : i.kind === 'event' && i.color ? i.color : `var(--ag-${i.kind})`)

/** one clock for the card: re-renders only this card, once a minute and when the app comes back */
function useMinute() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 60000)
    const vis = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return now
}

/** "Now & next": today on a clock, what's next and how long until it, and one-tap scheduling */
export default function Agenda({ onOpenTask }) {
  const { tasks, focus, sessions, settings, phone, updateTask, restoreTasks, snoozeTasks } = useData()
  const { toast } = useUX()
  const now = useMinute()
  const today = keyOf(new Date(now))
  const focusLen = settings.focusLen || 25
  const cal = useCalendarEvents(today)
  const items = useMemo(() => agendaFor({ tasks, focus, sessions, events: cal.events, today, focusLen, now }), [tasks, focus, sessions, cal.events, today, focusLen, now])
  const todo = useMemo(() => unscheduled(tasks, today), [tasks, today])
  const peak = useMemo(() => peakWindow(focus, phone.days, today), [focus, phone.days, today])
  const [editId, setEditId] = useState(null)
  const [fitOpen, setFitOpen] = useState(false)
  const [schedId, setSchedId] = useState(null)
  const [allPast, setAllPast] = useState(false)
  const [allTodo, setAllTodo] = useState(false)

  const canFit = useMemo(() => todo.length >= 2 && autoPlan({ tasks: todo, items, today, now, focusLen, endHour: END_HOUR }).placed.length > 0, [todo, items, today, now, focusLen])
  const timed = items.filter(isBusy), allDay = items.filter(i => i.allDay), line = items.filter(i => !i.allDay)
  if (!timed.length && !todo.length && !allDay.length && !cal.canAsk) return null

  const next = nextUp(items, now)
  const then = next && afterThat(items, next.item)
  const open = t => (onOpenTask ? onOpenTask(t) : setEditId(t.id))
  const editing = editId && tasks.find(t => t.id === editId)
  const scheduling = schedId && tasks.find(t => t.id === schedId)

  // timeline: everything that started before now sits above the "now" marker
  const before = line.filter(i => i.start <= now), after = line.filter(i => i.start > now)
  const pastDone = before.filter(i => i.past)
  const hidden = allPast || pastDone.length <= SHOW_PAST + 1 ? 0 : pastDone.length - SHOW_PAST
  // fold only the oldest finished items; never the task in progress
  const folded = new Set(pastDone.slice(0, hidden))
  const shownBefore = before.filter(i => !folded.has(i))
  const todoShown = allTodo ? todo : todo.slice(0, SHOW_TODO)

  const schedule = (t, time) => {
    const prev = t
    updateTask(t.id, schedulePatch(t, time, today))
    setSchedId(null)
    haptic(16)
    toast(`Scheduled for ${fmtTime(time)}`, { icon: '🕒', action: { label: 'Undo', onClick: () => restoreTasks([prev]) } })
  }

  const row = i => {
    const cur = isBusy(i) && i.start <= now && now < i.end
    const len = fmtMins(Math.round((i.end - i.start) / 60000))
    const body = <>
      <span className="ag-time"><b>{clock(i.start)}</b><small>{clock(i.end)}</small></span>
      <span className="ag-rail" aria-hidden="true"><i style={{ '--c': dotColor(i) }} /></span>
      <span className="ag-what">
        <span className="ag-title">{i.title}</span>
        <span className="muted small">{cur ? `Now · ${len}` : i.kind !== 'task' ? `${KIND[i.kind].label} · ${len}` : len}</span>
      </span>
      {i.kind !== 'task' && <Icon name={KIND[i.kind].icon} size={16} />}
    </>
    const cls = `ag-item ${i.past ? 'past' : ''} ${cur ? 'cur' : ''}`
    return <li key={i.id}>
      {i.kind === 'task'
        ? <button type="button" className={cls} onClick={() => open(i.task)} aria-label={`${i.title}, ${clock(i.start)} to ${clock(i.end)}. Edit task`}>{body}</button>
        : <div className={cls}>{body}</div>}
    </li>
  }

  return (
    <>
      <h2 className="section">Now &amp; next</h2>
      <section className="card agenda" aria-label="Now and next">
        {allDay.length > 0 && <p className="ag-allday"><Icon name="calendar" size={15} /><span className="ag-title"><span className="muted">All day ·</span> {allDay.map(i => i.title).join(', ')}</span></p>}
        {next ? (() => {
          const head = <>
            <span className="ag-big-dot" style={{ '--c': dotColor(next.item) }} aria-hidden="true" />
            <span className="grow">
              <span className="ag-next"><b>{next.item.title}</b> <span className="ag-rel"><span className="muted">·</span> {relLabel(next)}</span></span>
              <span className="muted small block">{clock(next.item.start)} – {clock(next.item.end)}{then ? ` · then ${then.title} at ${clock(then.start)}` : ''}</span>
            </span>
            {next.item.kind === 'event' && <Icon name="calendar" size={16} />}
          </>
          return next.item.kind === 'task'
            ? <button type="button" className="ag-head" onClick={() => open(next.item.task)} aria-label={`${next.item.title}, ${relLabel(next)}. Edit task`}>{head}</button>
            : <div className="ag-head">{head}</div>
        })() : (
          <div className="ag-head ag-free">
            <span className="ag-big-dot" style={{ '--c': 'var(--accent)' }} aria-hidden="true" />
            <span className="grow"><b>{timed.length ? 'Nothing else on the clock today' : 'Nothing on the clock yet'}</b>
              <span className="muted small block">{todo.length ? 'Give a task a time and it lands here.' : 'The rest of the day is yours.'}</span></span>
          </div>
        )}

        {line.length > 0 && (
          <ol className="ag-line" aria-label="Today’s timeline">
            {hidden > 0 && <li><button type="button" className="link ag-more" onClick={() => setAllPast(true)}>Show {hidden} earlier</button></li>}
            {shownBefore.map(row)}
            <li className="ag-now" aria-label={`Now, ${clock(now)}`}><span>Now · {clock(now)}</span></li>
            {after.map(row)}
          </ol>
        )}

        {todo.length > 0 && (
          <div className="ag-todo">
            <div className="ag-sub-row"><p className="muted small ag-sub">No time yet</p>
              {(canFit || fitOpen) && <button type="button" className="ghost small-btn ag-sched" onClick={() => setFitOpen(true)}>Fit into my day</button>}</div>
            {todoShown.map(t => (
              <div key={t.id} className="ag-todo-row">
                <span className="grow ag-todo-what"><span className="ag-title">{t.title}</span>{t.due && t.due < today && <span className="small late">Overdue</span>}</span>
                <button type="button" className="ghost small-btn ag-sched" onClick={() => setSchedId(t.id)} aria-label={`Schedule ${t.title}`}><Icon name="clock" size={15} /> Schedule</button>
              </div>
            ))}
            {todo.length > SHOW_TODO && <button type="button" className="link ag-more" onClick={() => setAllTodo(v => !v)}>{allTodo ? 'Show fewer' : `Show ${todo.length - SHOW_TODO} more`}</button>}
          </div>
        )}
        {cal.canAsk && <button type="button" className="link ag-more ag-cal-ask" onClick={cal.request}>Show your calendar</button>}
      </section>

      {scheduling && <ScheduleSheet task={scheduling} items={items} now={now} today={today} focusLen={focusLen} onPick={time => schedule(scheduling, time)} onClose={() => setSchedId(null)} />}
      {fitOpen && <FitSheet peak={peak} todo={todo} items={items} now={now} today={today} focusLen={focusLen}
        onApply={({ patches, moveIds, label }) => {
          const ids = new Set([...patches.map(p => p.id), ...moveIds]), snaps = tasks.filter(t => ids.has(t.id))
          patches.forEach(p => updateTask(p.id, p.patch))
          if (moveIds.length) snoozeTasks(moveIds)
          setFitOpen(false); haptic(16)
          toast(label, { icon: '🕒', action: { label: 'Undo', onClick: () => restoreTasks(snaps) } })
        }} onClose={() => setFitOpen(false)} />}
      {editing && <TaskEditor task={editing} onClose={() => setEditId(null)} />}
    </>
  )
}

/** pick a start time: up to 3 free half-hour slots, or any time */
function ScheduleSheet({ task, items, now, today, focusLen, onPick, onClose }) {
  const dur = taskMinutes(task, focusLen)
  const slots = useMemo(() => freeSlots(items, now, { durMin: dur, count: 3, endHour: END_HOUR }), [items, now, dur])
  const [time, setTime] = useState(slots[0] || '')
  const clash = clashWith(items.filter(i => i.id !== task.id), today, time, dur)
  const passed = time && time < hmOf(now)
  return (
    <Sheet title="Pick a time" onClose={onClose}>
      <p className="ag-sheet-task"><b>{task.title}</b><span className="muted small block">About {fmtMins(dur)} today</span></p>
      {slots.length > 0 ? <>
        <p className="muted small ag-sub">Free slots</p>
        <div className="ag-slots">
          {slots.map(s => <button key={s} type="button" className="chip ag-slot" onClick={() => onPick(s)} aria-label={`Schedule at ${fmtTime(s)}`}>{fmtTime(s)}</button>)}
        </div>
      </> : <p className="muted small">No free slot left before {fmtTime(`${END_HOUR}:00`)}. You can still pick any time.</p>}
      <form className="ag-pick" onSubmit={e => { e.preventDefault(); if (time) onPick(time) }}>
        <label className="ed-field grow"><span>Other time</span><input type="time" value={time} onChange={e => setTime(e.target.value)} /></label>
        <button type="submit" className="primary small-btn" disabled={!time}>Set time</button>
      </form>
      {(clash || passed) && <p className="muted small ag-hint" role="status">{passed ? 'That time has already passed today.' : `Overlaps ${clash.title} at ${clock(clash.start)}.`}</p>}
    </Sheet>
  )
}

/** preview of "Fit into my day": a proposed time per task, untick to leave one out, nothing changes until Schedule */
function FitSheet({ peak, todo, items, now, today, focusLen, onApply, onClose }) {
  const [gap, setGap] = useState(true), [tmr, setTmr] = useState(false), [off, setOff] = useState(() => new Set())
  const ordered = useMemo(() => [...todo].sort(todayOrder(today)), [todo, today])
  const plan = useMemo(() => autoPlan({ tasks: ordered.filter(t => !off.has(t.id)), items, today, now, focusLen, endHour: END_HOUR, buffer: gap ? 10 : 0, peak }), [ordered, off, items, today, now, focusLen, gap, peak])
  const at = useMemo(() => new Map(plan.placed.map(p => [p.id, p])), [plan])
  const lost = new Set(plan.leftover), left = ordered.filter(t => lost.has(t.id))
  const rows = ordered.filter(t => !lost.has(t.id))
  const n = plan.placed.length, m = tmr ? left.length : 0
  const flip = id => setOff(o => { const x = new Set(o); x.has(id) ? x.delete(id) : x.add(id); return x })
  const apply = () => onApply({
    patches: applyPatches(todo, plan.placed, today), moveIds: tmr ? left.map(t => t.id) : [],
    label: n ? `Scheduled ${n} task${n > 1 ? 's' : ''}` : `Moved ${m} to tomorrow`,
  })
  const range = p => `${clock(p.start)}–${clock(p.end)}`
  return (
    <Sheet title="Fit into my day" onClose={onClose}>
      {n === 0 && left.length > 0 && <p className="ag-sheet-task"><b>No free time left today</b><span className="muted small block">Move these to tomorrow, or give them a time yourself.</span></p>}
      {rows.length > 0 && <div className="plan-list ag-fit" role="group" aria-label="Proposed times">
        {rows.map(t => {
          const p = at.get(t.id), on = !!p
          return <button type="button" key={t.id} className={`plan-row ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => flip(t.id)}>
            <span className={`plan-tog q-${quadrantOf(t)}`}><Icon name="check" size={13} stroke={3} /></span>
            <span className="grow ag-fit-what"><span className="ag-title">{t.title}</span>
              <span className="small muted block">{p ? range(p) : 'Left out'}{p && t.due && t.due > today ? ` · reminder on ${fmtDay(t.due, today)}` : p && t.due && t.due < today ? ' · overdue, no reminder' : ''}</span></span>
          </button>
        })}
      </div>}
      {left.length > 0 && <div className="ag-wont">
        <p className="muted small ag-sub">Won’t fit today ({left.length})</p>
        <ul className="ag-wont-list">{left.map(t => <li key={t.id} className="ag-title">{t.title}</li>)}</ul>
        <div className="ag-fit-opt"><span>Move these to tomorrow</span><Toggle on={tmr} onChange={setTmr} label="Move these to tomorrow" /></div>
      </div>}
      <div className="ag-fit-opt"><span>Leave 10 min between</span><Toggle on={gap} onChange={setGap} label="Leave 10 min between" /></div>
      {(n > 0 || m > 0) && <div className="btn-row sd-foot"><button type="button" className="primary grow small-btn" onClick={apply}>{n ? `Schedule ${n}` : `Move ${m} to tomorrow`}</button></div>}
    </Sheet>
  )
}
