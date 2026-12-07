import { useState } from 'react'
import { useData } from './data.jsx'
import { fmtSpan } from './timelog.js'
import { haptic, useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { useTaskOps } from './taskHooks.js'
import { keyOf } from './taskDates.js'
import { tr } from './i18n.js'

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** shown when a focus session ends: what you did, and what to do with the thoughts you parked */
export default function FocusRecap({ summary, task, parked, onClose }) {
  const { tasks, planTasks } = useData()
  const { toast } = useUX()
  const ops = useTaskOps()
  const [planned, setPlanned] = useState(() => new Set())
  const [taskDone, setTaskDone] = useState(false)
  const list = parked.map(id => tasks.find(t => t.id === id)).filter(Boolean)
  const { minutes, rounds } = summary
  const steps = task?.subtasks?.length ? `${task.subtasks.filter(s => s.done).length} of ${task.subtasks.length} steps done` : ''
  const plan = t => { planTasks([t.id], keyOf()); setPlanned(s => new Set(s).add(t.id)); haptic(10); toast(tr("Planned for today"), { icon: '📅' }) }

  return (
    <div className="focus-run focus recap" role="dialog" aria-label={tr("Focus recap")}>
      <div />
      <div className="recap-body">
        <h2 className="recap-title">{minutes >= 25 ? tr("Nice work") : tr("Session done")}</h2>
        <p className="recap-line">{tr("{v1} focused", { v1: fmtSpan(minutes * 60000) })}{rounds > 0 && tr(" · {rounds} round{v1}", { rounds, v1: rounds === 1 ? '' : 's' })}</p>
        {task && <p className="focus-note">{clip(task.title, 40)}{steps && ` · ${steps}`}</p>}
        {task && !task.done && !taskDone && <button type="button" className="ghost glass-btn focus-done-task" onClick={() => { ops.complete(task); setTaskDone(true) }}><Icon name="check" size={16} stroke={3} /> {tr("Mark “{v1}” done", { v1: clip(task.title, 30) })}</button>}
        {list.length > 0 && <>
          <h3 className="recap-h">{tr("Parked thoughts")}</h3>
          <ul className="recap-list">
            {list.map(t => (
              <li key={t.id}>
                <span className="grow">{t.title}</span>
                {planned.has(t.id) || t.today === keyOf()
                  ? <span className="recap-planned">{tr("Planned")}</span>
                  : <button type="button" className="ghost glass-btn" onClick={() => plan(t)} aria-label={tr("Plan for today: {t_title}", { t_title: t.title })}>{tr("Today")}</button>}
                <button type="button" className="ghost glass-btn" onClick={() => ops.remove(t)} aria-label={tr("Delete: {t_title}", { t_title: t.title })}>{tr("Delete")}</button>
              </li>
            ))}
          </ul>
          <p className="focus-note">{tr("The rest stay in Tasks under Anytime.")}</p>
        </>}
      </div>
      <button type="button" className="primary big" onClick={onClose}>{tr("Close")}</button>
    </div>
  )
}
