import { useMemo, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { Sheet } from './ui.jsx'
import { bucketOf, completionsOf, fmtTime, hourNow, keyOf, plusDays, todayOrder } from './taskDates.js'
import { clock } from './timelog.js'
import { agendaFor, freeSlots, unscheduled, taskMinutes, schedulePatch, clashWith, fmtMins, hmOf } from './agenda.js'
import { dayStartFor, DAY_END_HOUR } from './planLoad.js'
import { TaskItem } from './TaskItem.jsx'
import { useFocusOn, useRoundsByTask, useTaskAct } from './taskHooks.js'
import { QuickAddInput } from './QuickAdd.jsx'
import TaskEditor from './TaskEditor.jsx'
import Icon from './Icon.jsx'
import StuckCard from './StuckCard.jsx'
import Shutdown from './Shutdown.jsx'
import { closedLine } from './shutdown.js'
import { dayClose, DISMISS_KEY } from './dayClose.js'

const ANY_MAX = 7, SHOW_PAST = 2

/**
 * Today in one list: calendar events and timed tasks in time order with a Now line, then untimed tasks
 * under "Any time". Each thing once. Tap a time to move it. `cal` is useCalendarEvents(today) from Home.
 */
export default function TodayTasks({ go, startFocus, now, cal }) {
  const data = useData(), { tasks, settings, sleep, updateTask, restoreTasks } = data
  const { toast } = useUX()
  const act = useTaskAct()
  const focusOn = useFocusOn(startFocus)
  const rounds = useRoundsByTask()
  const [edit, setEdit] = useState(null)
  const [schedId, setSchedId] = useState(null)
  const [allPast, setAllPast] = useState(false)
  const [shutting, setShutting] = useState(false)
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) } catch { return null } })
  const addRef = useRef(null)
  const today = keyOf(new Date(now)), h = hourNow()
  const defaults = useMemo(() => ({ today }), [today])
  const focusLen = settings.focusLen || 25

  const items = useMemo(() => agendaFor({ tasks, today, focusLen, now, events: cal.events }).filter(i => i.kind === 'task' || i.kind === 'event'), [tasks, today, focusLen, now, cal.events])
  const anyTime = useMemo(() => unscheduled(tasks, today).sort(todayOrder(today)), [tasks, today])
  const list = tasks.filter(t => !t.done && bucketOf(t, today) === 'today').sort(todayOrder(today))
  const doneToday = tasks.filter(t => completionsOf(t).some(ts => keyOf(new Date(ts)) === today))
  const closed = settings.taskShutdown === today // evening shutdown done (Shutdown.jsx)
  const nudge = dayClose(new Date(now), data, settings.taskShutdown, dismissed)
  const wrapDue = !closed && h >= 18 && list.length > 0
  const showWrap = wrapDue && !nudge.show // the nudge line is the entry point until dismissed
  const dismissNudge = () => { try { localStorage.setItem(DISMISS_KEY, today) } catch { /* private mode */ } setDismissed(today) }
  const plannedTmr = closed ? tasks.filter(t => !t.done && t.today === plusDays(today, 1)).length : 0
  const names = l => l.slice(0, 3).map(t => t.title).join(', ') + (l.length > 3 ? ` +${l.length - 3}` : '')

  // the timeline: all-day events on one line, then timed things; only finished calendar events fold
  const allDay = items.filter(i => i.allDay), line = items.filter(i => !i.allDay)
  const before = line.filter(i => i.start <= now), after = line.filter(i => i.start > now)
  const pastEv = before.filter(i => i.kind === 'event' && i.past)
  const hidden = allPast || pastEv.length <= SHOW_PAST + 1 ? 0 : pastEv.length - SHOW_PAST
  const folded = new Set(pastEv.slice(0, hidden))
  const shownBefore = before.filter(i => !folded.has(i))
  const empty = !list.length && !line.length && !allDay.length
  const scheduling = schedId && tasks.find(t => t.id === schedId)
  const focusAdd = () => addRef.current?.querySelector('input')?.focus()

  const retime = (t, time) => {
    updateTask(t.id, time ? schedulePatch(t, time, today) : { time: null })
    setSchedId(null); haptic(16)
    toast(time ? `Moved to ${fmtTime(time)}` : 'Moved to Any time', { icon: '🕒', action: { label: 'Undo', onClick: () => restoreTasks([t]) } })
  }

  const row = i => {
    const span = `${clock(i.start)} to ${clock(i.end)}`
    const time = <><b>{clock(i.start)}</b><small>{clock(i.end)}</small></>
    if (i.kind === 'event') return (
      <li key={i.id} className={`dl-row ${i.past ? 'past' : ''}`}>
        <span className="dl-time">{time}</span>
        <div className="dl-event" style={{ '--c': i.color || 'var(--ag-event)' }}>
          <span className="dl-ev-what"><span className="dl-ev-title">{i.title}</span><span className="muted small">Calendar · {fmtMins(Math.round((i.end - i.start) / 60000))}</span></span>
          <Icon name="calendar" size={16} />
        </div>
      </li>
    )
    return (
      <li key={i.id} className="dl-row">
        <button type="button" className="dl-time" onClick={() => setSchedId(i.task.id)} aria-label={`${i.title}, ${span}. Change time`}>{time}</button>
        <div className="dl-task"><TaskItem t={i.task} today={today} rounds={rounds[i.task.id] || 0} act={act} onOpen={setEdit} hideDay={today} onFocus={focusOn} /></div>
      </li>
    )
  }

  return (
    <>
      <div className="section-row">
        <h2 className="section">Today {list.length > 0 && <small className="muted">{list.length} to do{doneToday.length ? ` · ${doneToday.length} done` : ''}</small>}</h2>
        <button className="link" onClick={() => go('focus', 'Tasks')}>All tasks</button>
      </div>
      <div className="today-add" ref={addRef}><QuickAddInput defaults={defaults} placeholder="Add to today…  try “call Sam 5pm”" /></div>

      {nudge.show && (
        <div className="row-item day-nudge">
          <button type="button" className="day-nudge-main" onClick={() => setShutting(true)}><span aria-hidden="true">🌙</span> {nudge.label}{'\u00a0'}· <b>{nudge.action}</b></button>
          <button type="button" className="icon-btn sm" onClick={dismissNudge} aria-label="Hide for today"><Icon name="x" size={16} /></button>
        </div>
      )}

      {showWrap && (
        <div className="card ritual wrap-card">
          <div className="ritual-head"><span className="ritual-emoji">🌙</span><div className="grow"><b>Wrap up the day</b>
            <div className="muted small">{doneToday.length ? `You finished ${doneToday.length}: ${names(doneToday)}.` : 'Nothing checked off today. That’s okay; tomorrow is a fresh page.'}</div></div></div>
          <div className="btn-row sd-wrap-btns">
            <button className="primary small-btn" onClick={() => setShutting(true)}>Close the day</button>
            <button className="ghost small-btn" onClick={() => act('snooze', list)}><Icon name="moon" size={15} /> Move {list.length} unfinished to tomorrow</button>
          </div>
        </div>
      )}

      {closed && (
        <div className="card ritual wrap-card sd-closed">
          <div className="ritual-head"><span className="ritual-emoji">🌙</span><div className="grow"><b>Day closed ✓</b>
            <div className="muted small">{closedLine(doneToday.length, settings.taskShutdownSum?.moved || 0, plannedTmr)}</div>
            {list.length > 0 && <button className="link small" onClick={() => setShutting(true)}>Decide the {list.length} still on today</button>}</div></div>
        </div>
      )}
      {shutting && <Shutdown today={today} onClose={() => setShutting(false)} />}

      {allDay.length > 0 && <p className="dl-allday"><Icon name="calendar" size={15} /><span className="dl-ev-title"><span className="muted">All day ·</span> {allDay.map(i => i.title).join(', ')}</span></p>}
      {line.length > 0 && (
        <ol className="day-list" aria-label="Today in time order">
          {hidden > 0 && <li><button type="button" className="link dl-more" onClick={() => setAllPast(true)}>Show {hidden} earlier</button></li>}
          {shownBefore.map(row)}
          <li className="dl-now" aria-label={`Now, ${clock(now)}`}><span>Now · {clock(now)}</span></li>
          {after.map(row)}
        </ol>
      )}

      {anyTime.length > 0 && <>
        {line.length > 0 && <p className="muted small dl-sub">Any time</p>}
        <div className="tlist home-tasks">
          {anyTime.slice(0, ANY_MAX).map(t => <TaskItem key={t.id} t={t} today={today} rounds={rounds[t.id] || 0} act={act} onOpen={setEdit} hideDay={today} onFocus={focusOn} />)}
        </div>
        {anyTime.length > ANY_MAX && <button className="link more-link" onClick={() => go('focus', 'Tasks')}>+{anyTime.length - ANY_MAX} more for today</button>}
      </>}
      {cal.canAsk && <button type="button" className="link dl-more" onClick={cal.request}>Show your calendar</button>}

      <StuckCard today={today} act={act} />

      {empty && !closed && (
        <button type="button" className="card next-card dl-empty" onClick={focusAdd}>
          <span className="row-icon"><Icon name={doneToday.length ? 'check' : 'sun'} size={20} /></span>
          <span className="grow"><b>{doneToday.length ? `All done: ${doneToday.length} finished today` : 'A clear day'}</b><span className="muted small block">{doneToday.length ? 'Add something else, or enjoy the rest of the day' : 'Tap to add the one thing that matters'}</span></span>
        </button>
      )}

      {scheduling && <TimeSheet task={scheduling} items={items} now={now} today={today} focusLen={focusLen} dayStart={dayStartFor({ sleep, now })}
        onPick={time => retime(scheduling, time)} onClose={() => setSchedId(null)} />}
      {edit && <TaskEditor task={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

/** move a task: up to 3 free slots, a time of your own, or back to Any time */
function TimeSheet({ task, items, now, today, focusLen, dayStart, onPick, onClose }) {
  const dur = taskMinutes(task, focusLen)
  const others = useMemo(() => items.filter(i => i.id !== task.id), [items, task.id])
  const slots = useMemo(() => freeSlots(others, now, { durMin: dur, count: 3, endHour: DAY_END_HOUR, dayStart }), [others, now, dur, dayStart])
  const [time, setTime] = useState(task.time || slots[0] || '')
  const clash = clashWith(others, today, time, dur)
  const passed = time && time < hmOf(now)
  return (
    <Sheet title="Change the time" onClose={onClose}>
      <p className="dl-sheet-task"><b>{task.title}</b><span className="muted small block">{task.time ? `${fmtTime(task.time)} · ` : ''}about {fmtMins(dur)}</span></p>
      {slots.length > 0 ? <>
        <p className="muted small dl-sub">Free slots</p>
        <div className="dl-slots">
          {slots.map(s => <button key={s} type="button" className="chip dl-slot" onClick={() => onPick(s)} aria-label={`Move to ${fmtTime(s)}`}>{fmtTime(s)}</button>)}
        </div>
      </> : <p className="muted small">No free slot left before {fmtTime(`${DAY_END_HOUR}:00`)}. You can still pick any time.</p>}
      <form className="dl-pick" onSubmit={e => { e.preventDefault(); if (time) onPick(time) }}>
        <label className="ed-field grow"><span>Other time</span><input type="time" value={time} onChange={e => setTime(e.target.value)} /></label>
        <button type="submit" className="primary small-btn" disabled={!time}>Set time</button>
      </form>
      {(clash || passed) && <p className="muted small dl-hint" role="status">{passed ? 'That time has already passed today.' : `Overlaps ${clash.title} at ${clock(clash.start)}.`}</p>}
      <button type="button" className="link dl-more" onClick={() => onPick(null)}>Move to Any time</button>
    </Sheet>
  )
}
