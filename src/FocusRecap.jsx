import { useState } from 'react'
import { useData } from './data.jsx'
import { fmtSpan } from './timelog.js'
import { haptic, useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { useTaskOps } from './taskHooks.js'
import { keyOf } from './taskDates.js'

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
  const plan = t => { planTasks([t.id], keyOf()); setPlanned(s => new Set(s).add(t.id)); haptic(10); toast('Planned for today', { icon: '📅' }) }

  return (
    <div className="focus-run focus recap" role="dialog" aria-label="Focus recap">
      <div />
      <div className="recap-body">
        <h2 className="recap-title">{minutes >= 25 ? 'Nice work' : 'Session done'}</h2>
        <p className="recap-line">{fmtSpan(minutes * 60000)} focused{rounds > 0 && ` · ${rounds} round${rounds === 1 ? '' : 's'}`}</p>
        {task && <p className="focus-note">{clip(task.title, 40)}{steps && ` · ${steps}`}</p>}
        {task && !task.done && !taskDone && <button type="button" className="ghost glass-btn focus-done-task" onClick={() => { ops.complete(task); setTaskDone(true) }}><Icon name="check" size={16} stroke={3} /> Mark “{clip(task.title, 30)}” done</button>}
        {list.length > 0 && <>
          <h3 className="recap-h">Parked thoughts</h3>
          <ul className="recap-list">
            {list.map(t => (
              <li key={t.id}>
                <span className="grow">{t.title}</span>
                {planned.has(t.id) || t.today === keyOf()
                  ? <span className="recap-planned">Planned</span>
                  : <button type="button" className="ghost glass-btn" onClick={() => plan(t)} aria-label={`Plan for today: ${t.title}`}>Today</button>}
                <button type="button" className="ghost glass-btn" onClick={() => ops.remove(t)} aria-label={`Delete: ${t.title}`}>Delete</button>
              </li>
            ))}
          </ul>
          <p className="focus-note">The rest stay in Tasks under Anytime.</p>
        </>}
      </div>
      <button type="button" className="primary big" onClick={onClose}>Close</button>
    </div>
  )
}
