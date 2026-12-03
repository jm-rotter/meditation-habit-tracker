import { useState } from 'react'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { dayKey } from './store.js'
import { Chips, Empty, Sheet, Toggle } from './ui.jsx'
import Icon from './Icon.jsx'

function TaskSheet({ task, preset, onClose }) {
  const { addTask, updateTask, removeTask } = useData()
  const [title, setTitle] = useState(task?.title || '')
  const [urgent, setUrgent] = useState(task?.urgent ?? preset?.urgent ?? false)
  const [important, setImportant] = useState(task?.important ?? preset?.important ?? true)
  const [due, setDue] = useState(task?.due || '')
  const q = quadrantOf({ urgent, important })
  const save = e => {
    e.preventDefault()
    if (!title.trim()) return
    const data = { title: title.trim(), urgent, important, due: due || null }
    task ? updateTask(task.id, data) : addTask(data)
    onClose()
  }
  return (
    <Sheet title={task ? 'Edit task' : 'New task'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <input autoFocus={!task} value={title} onChange={e => setTitle(e.target.value)} placeholder="What needs doing?" maxLength={120} />
        <div className="row-between"><div><strong>Urgent</strong><div className="muted small">Needs attention soon, with a deadline</div></div><Toggle on={urgent} onChange={setUrgent} label="Urgent" /></div>
        <div className="row-between"><div><strong>Important</strong><div className="muted small">Moves you toward your goals and values</div></div><Toggle on={important} onChange={setImportant} label="Important" /></div>
        <div className={`q-preview q-${q}`}>Goes to: <b>{QUADRANTS[q].title}</b> <span>{QUADRANTS[q].hint}</span></div>
        <label className="field">Due date (optional)<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        <div className="btn-row">
          {task && <button type="button" className="danger" onClick={() => { removeTask(task.id); onClose() }}><Icon name="trash" size={18} /> Delete</button>}
          <button className="primary grow" type="submit">{task ? 'Save' : 'Add task'}</button>
        </div>
      </form>
    </Sheet>
  )
}

function TaskRow({ t, onEdit, draggable }) {
  const { toggleTask } = useData()
  const overdue = t.due && !t.done && t.due < dayKey()
  return (
    <div className={`task ${t.done ? 'done' : ''}`} draggable={draggable} onDragStart={e => e.dataTransfer.setData('text/plain', t.id)}>
      <button className={`check ${t.done ? 'on' : ''}`} onClick={() => toggleTask(t.id)} aria-label={`${t.done ? 'Uncomplete' : 'Complete'} ${t.title}`}>{t.done && <Icon name="check" size={14} stroke={3} />}</button>
      <button className="task-body" onClick={() => onEdit(t)}>
        <span className="task-title">{t.title}</span>
        {t.due && <span className={`due ${overdue ? 'late' : ''}`}>{overdue ? 'Overdue · ' : ''}{new Date(t.due + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
      </button>
    </div>
  )
}

export default function Tasks() {
  const { tasks, updateTask } = useData()
  const [view, setView] = useState('Matrix')
  const [sheet, setSheet] = useState(null)
  const [showDone, setShowDone] = useState(false)
  const [over, setOver] = useState(null)
  const open = tasks.filter(t => !t.done), done = tasks.filter(t => t.done)
  const weekAgo = Date.now() - 7 * 864e5
  const doneWeek = done.filter(t => (t.doneAt || 0) > weekAgo).length

  const drop = (e, q) => {
    e.preventDefault(); setOver(null)
    const id = e.dataTransfer.getData('text/plain')
    if (id) updateTask(id, { urgent: QUADRANTS[q].urgent, important: QUADRANTS[q].important })
  }

  return (
    <section>
      <header className="page-head">
        <h1 className="serif">Priorities</h1>
        <p className="muted">{open.length} open · {doneWeek} done this week</p>
      </header>
      <Chips options={['Matrix', 'List']} value={view} onChange={setView} />

      {view === 'Matrix' && (
        <>
          <div className="axis"><span /><span>Urgent</span><span>Not urgent</span></div>
          <div className="matrix">
            <div className="axis-y"><span>Important</span></div>
            {['do', 'plan'].map(renderQuadrant)}
            <div className="axis-y"><span>Not important</span></div>
            {['delegate', 'drop'].map(renderQuadrant)}
          </div>
          <p className="muted small center">Tap a task to edit · drag between boxes on desktop · or flip Urgent / Important in the editor</p>
        </>
      )}

      {view === 'List' && (
        <div>
          {open.length === 0 && <Empty emoji="🌤️" title="All clear" text="No open tasks. Add something that matters." />}
          {Object.keys(QUADRANTS).map(q => {
            const items = open.filter(t => quadrantOf(t) === q)
            if (!items.length) return null
            return <div key={q} className="list-group"><div className={`group-head q-${q}`}>{QUADRANTS[q].title} <span>{items.length}</span></div>{items.map(t => <TaskRow key={t.id} t={t} onEdit={setSheet} />)}</div>
          })}
        </div>
      )}

      {done.length > 0 && (
        <div className="list-group">
          <button className="link" onClick={() => setShowDone(s => !s)}>{showDone ? 'Hide' : 'Show'} completed ({done.length})</button>
          {showDone && done.map(t => <TaskRow key={t.id} t={t} onEdit={setSheet} />)}
        </div>
      )}

      <button className="fab" onClick={() => setSheet({ new: true })} aria-label="Add task"><Icon name="plus" size={28} stroke={2.4} /></button>
      {sheet && <TaskSheet task={sheet.new || sheet.preset ? null : sheet} preset={sheet.preset} onClose={() => setSheet(null)} />}
    </section>
  )

  function renderQuadrant(q) {
    const items = open.filter(t => quadrantOf(t) === q)
    return (
      <div key={q} className={`quad q-${q} ${over === q ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(q) }} onDragLeave={() => setOver(null)} onDrop={e => drop(e, q)}>
        <div className="quad-head">
          <div><b>{QUADRANTS[q].title}</b><span className="count">{items.length}</span></div>
          <button className="mini-add" onClick={() => setSheet({ preset: QUADRANTS[q], new: true })} aria-label={`Add to ${QUADRANTS[q].title}`}><Icon name="plus" size={16} stroke={2.4} /></button>
        </div>
        <div className="quad-list">
          {items.length === 0 && <span className="quad-empty">{q === 'do' ? 'Crises & deadlines' : q === 'plan' ? 'Goals & growth' : q === 'delegate' ? 'Interruptions' : 'Time-wasters'}</span>}
          {items.map(t => <TaskRow key={t.id} t={t} onEdit={setSheet} draggable />)}
        </div>
      </div>
    )
  }
}
