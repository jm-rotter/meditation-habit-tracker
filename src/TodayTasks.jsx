import { useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { haptic } from './ux.jsx'
import { bucketOf, completionsOf, hourNow, keyOf, planSuggestions, plusDays, todayOrder } from './taskDates.js'
import { TaskItem } from './TaskItem.jsx'
import { useFocusOn, useRoundsByTask, useTaskAct } from './taskHooks.js'
import QuickAdd from './QuickAdd.jsx'
import TaskEditor from './TaskEditor.jsx'
import Icon from './Icon.jsx'
import StuckCard from './StuckCard.jsx'
import Shutdown from './Shutdown.jsx'
import { closedLine } from './shutdown.js'
import { dayClose, DISMISS_KEY } from './dayClose.js'

const HOME_MAX = 7

/** Today screen's task rituals: plan the day (morning), today's list with Focus, wrap up (evening) */
export default function TodayTasks({ go, startFocus }) {
  const { tasks, planTasks, settings, updateSettings } = useData()
  const act = useTaskAct()
  const focusOn = useFocusOn(startFocus)
  const rounds = useRoundsByTask()
  const [edit, setEdit] = useState(null)
  const [adding, setAdding] = useState(false)
  const [off, setOff] = useState([]) // suggestions the user unticked
  const [shutting, setShutting] = useState(false)
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) } catch { return null } })
  const today = keyOf(), h = hourNow()

  const list = tasks.filter(t => !t.done && bucketOf(t, today) === 'today').sort(todayOrder(today))
  const planned = list.filter(t => t.today && t.today <= today)
  const doneToday = tasks.filter(t => completionsOf(t).some(ts => keyOf(new Date(ts)) === today))
  const sugg = planSuggestions(tasks, today).slice(0, Math.max(1, 3 - planned.length))
  const closed = settings.taskShutdown === today // evening shutdown done (Shutdown.jsx)
  const showPlan = !closed && sugg.length > 0 && planned.length < 3 && (h < 14 || planned.length === 0) && settings.taskPlanSkip !== today
  const nudge = dayClose(new Date(), tasks, settings.taskShutdown, dismissed)
  const wrapDue = !closed && h >= 18 && list.length > 0
  const showWrap = wrapDue && !nudge.show // the nudge line is the entry point until dismissed
  const dismissNudge = () => { try { localStorage.setItem(DISMISS_KEY, today) } catch { /* private mode */ } setDismissed(today) }
  const pick = sugg.filter(t => !off.includes(t.id))
  // while the plan card is up, its suggestions show there instead of twice
  const shown = showPlan && !wrapDue ? list.filter(t => !sugg.includes(t)) : list

  const planPicked = () => { planTasks(pick.map(t => t.id), today); setOff([]); haptic(16) }
  const plannedTmr = closed ? tasks.filter(t => !t.done && t.today === plusDays(today, 1)).length : 0
  const names = l => l.slice(0, 3).map(t => t.title).join(', ') + (l.length > 3 ? ` +${l.length - 3}` : '')

  return (
    <>
      <div className="section-row">
        <h2 className="section">Today {list.length > 0 && <small className="muted">{list.length} to do{doneToday.length ? ` · ${doneToday.length} done` : ''}</small>}</h2>
        <button className="link" onClick={() => go('focus', 'Tasks')}>All tasks</button>
      </div>

      {nudge.show && (
        <div className="row-item day-nudge">
          <button type="button" className="day-nudge-main" onClick={() => setShutting(true)}><span aria-hidden="true">🌙</span> {nudge.label}</button>
          <button type="button" className="icon-btn sm" onClick={dismissNudge} aria-label="Hide for today"><Icon name="x" size={16} /></button>
        </div>
      )}

      {showWrap && (
        <div className="card ritual wrap-card">
          <div className="ritual-head"><span className="ritual-emoji">🌙</span><div className="grow"><b>Wrap up the day</b>
            <div className="muted small">{doneToday.length ? `You finished ${doneToday.length}: ${names(doneToday)}.` : 'Nothing checked off today. That’s okay; tomorrow is a fresh page.'}</div></div></div>
          <div className="btn-row sd-wrap-btns">
            <button className="primary small-btn" onClick={() => setShutting(true)}>Shut down the day</button>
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
      {shutting && <Shutdown list={list} today={today} onClose={() => setShutting(false)} />}

      {showPlan && !wrapDue && (
        <div className="card ritual plan-card">
          <div className="ritual-head"><span className="ritual-emoji">☀️</span>
            <div className="grow"><b>Plan your day</b><div className="muted small">{planned.length ? 'Add a couple more?' : 'Pick up to 3 things that would make today a win.'}</div></div>
            <button className="icon-btn sm" onClick={() => updateSettings({ taskPlanSkip: today })} aria-label="Not today"><Icon name="x" size={16} /></button>
          </div>
          <div className="plan-list">
            {sugg.map(t => {
              const on = !off.includes(t.id)
              return (
                <button key={t.id} className={`plan-row ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => setOff(o => (on ? [...o, t.id] : o.filter(x => x !== t.id)))}>
                  <span className={`plan-tog q-${quadrantOf(t)}`}><Icon name="check" size={13} stroke={3} /></span>
                  <span className="grow">{t.title}{t.due && t.due <= today && <span className="small late block">{t.due < today ? 'Overdue' : 'Due today'}</span>}</span>
                </button>
              )
            })}
          </div>
          <div className="btn-row">
            <button className="primary grow small-btn" disabled={!pick.length} onClick={planPicked}>Plan {pick.length || ''} for today</button>
            <button className="ghost small-btn" onClick={() => go('focus', 'Tasks')}>Choose others</button>
          </div>
        </div>
      )}

      {shown.length > 0 && <div className="tlist home-tasks">
        {shown.slice(0, HOME_MAX).map(t => <TaskItem key={t.id} t={t} today={today} rounds={rounds[t.id] || 0} act={act} onOpen={setEdit} hideDay={today} onFocus={focusOn} />)}
      </div>}
      {shown.length > HOME_MAX && <button className="link more-link" onClick={() => go('focus', 'Tasks')}>+{shown.length - HOME_MAX} more for today</button>}

      <StuckCard today={today} act={act} />

      {list.length === 0 && !showPlan && !closed && (
        <button className="card next-card next-empty" onClick={() => setAdding(true)}>
          <span className="row-icon"><Icon name={doneToday.length ? 'check' : 'target'} size={20} /></span>
          <div className="grow"><b>{doneToday.length ? `All done: ${doneToday.length} finished today` : 'What matters most today?'}</b><span className="muted small block">{doneToday.length ? 'Add something else, or enjoy the rest of the day' : 'Add one important task, then focus on it'}</span></div>
          <Icon name="plus" />
        </button>
      )}
      {(list.length > 0 || showPlan || closed) && <button className="add-row" onClick={() => setAdding(true)}><Icon name="plus" size={16} stroke={2.4} /> Add a task</button>}

      {edit && <TaskEditor task={edit} onClose={() => setEdit(null)} />}
      {adding && <QuickAdd defaults={{ today }} onClose={() => setAdding(false)} />}
    </>
  )
}
