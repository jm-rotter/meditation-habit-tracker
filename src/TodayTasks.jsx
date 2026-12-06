import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { bucketOf, completionsOf, hourNow, keyOf, plusDays, todayOrder } from './taskDates.js'
import { TaskItem } from './TaskItem.jsx'
import { useFocusOn, useRoundsByTask, useTaskAct } from './taskHooks.js'
import { QuickAddInput } from './QuickAdd.jsx'
import TaskEditor from './TaskEditor.jsx'
import Icon from './Icon.jsx'
import StuckCard from './StuckCard.jsx'
import Shutdown from './Shutdown.jsx'
import { closedLine } from './shutdown.js'
import { dayClose, DISMISS_KEY } from './dayClose.js'

const HOME_MAX = 7

/** Today screen's tasks: add in one line (times and days are read from the words), today's list with Focus, wrap up (evening). Planning is PlannedCard's job. */
export default function TodayTasks({ go, startFocus }) {
  const { tasks, settings } = useData()
  const act = useTaskAct()
  const focusOn = useFocusOn(startFocus)
  const rounds = useRoundsByTask()
  const [edit, setEdit] = useState(null)
  const [shutting, setShutting] = useState(false)
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) } catch { return null } })
  const today = keyOf(), h = hourNow()
  const defaults = useMemo(() => ({ today }), [today])

  const list = tasks.filter(t => !t.done && bucketOf(t, today) === 'today').sort(todayOrder(today))
  const doneToday = tasks.filter(t => completionsOf(t).some(ts => keyOf(new Date(ts)) === today))
  const closed = settings.taskShutdown === today // evening shutdown done (Shutdown.jsx)
  const nudge = dayClose(new Date(), tasks, settings.taskShutdown, dismissed)
  const wrapDue = !closed && h >= 18 && list.length > 0
  const showWrap = wrapDue && !nudge.show // the nudge line is the entry point until dismissed
  const dismissNudge = () => { try { localStorage.setItem(DISMISS_KEY, today) } catch { /* private mode */ } setDismissed(today) }
  const plannedTmr = closed ? tasks.filter(t => !t.done && t.today === plusDays(today, 1)).length : 0
  const names = l => l.slice(0, 3).map(t => t.title).join(', ') + (l.length > 3 ? ` +${l.length - 3}` : '')

  return (
    <>
      <div className="section-row">
        <h2 className="section">Today {list.length > 0 && <small className="muted">{list.length} to do{doneToday.length ? ` · ${doneToday.length} done` : ''}</small>}</h2>
        <button className="link" onClick={() => go('focus', 'Tasks')}>All tasks</button>
      </div>
      <div className="today-add"><QuickAddInput defaults={defaults} placeholder="Add to today…  try “call Sam 5pm”" /></div>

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

      {list.length > 0 && <div className="tlist home-tasks">
        {list.slice(0, HOME_MAX).map(t => <TaskItem key={t.id} t={t} today={today} rounds={rounds[t.id] || 0} act={act} onOpen={setEdit} hideDay={today} onFocus={focusOn} />)}
      </div>}
      {list.length > HOME_MAX && <button className="link more-link" onClick={() => go('focus', 'Tasks')}>+{list.length - HOME_MAX} more for today</button>}

      <StuckCard today={today} act={act} />

      {list.length === 0 && !closed && (
        <div className="card next-card next-empty">
          <span className="row-icon"><Icon name={doneToday.length ? 'check' : 'target'} size={20} /></span>
          <div className="grow"><b>{doneToday.length ? `All done: ${doneToday.length} finished today` : 'What matters most today?'}</b><span className="muted small block">{doneToday.length ? 'Add something else above, or enjoy the rest of the day' : 'Type it above, then tap ▶ to focus on it'}</span></div>
        </div>
      )}

      {edit && <TaskEditor task={edit} onClose={() => setEdit(null)} />}
    </>
  )
}
