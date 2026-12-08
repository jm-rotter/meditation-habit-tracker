import { useRef, useState } from 'react'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { Empty, Segmented } from './ui.jsx'
import HabitWeek from './HabitWeek.jsx'
import { weekStartOf } from './habitStats.js'
import { countOn, goalOf } from './habitAmount.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { PART_LABEL, groupHabits, weekRing } from './habitGroups.js'
import { tr } from './i18n.js'

const R = 21, C = 2 * Math.PI * R

/** long press opens the detail; a press that became a long press doesn't also tap */
function usePress(onTap, onLong) {
  const t = useRef(null), long = useRef(false)
  const clear = () => clearTimeout(t.current)
  return {
    onPointerDown: () => { long.current = false; clear(); t.current = setTimeout(() => { long.current = true; onLong() }, 450) },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onContextMenu: e => e.preventDefault(),
    onClick: () => { clear(); if (!long.current) onTap() },
  }
}

function Tile({ h, state, onTap, onOpen }) {
  const { habitDone, settings } = useData()
  const today = dayKey(), done = k => habitDone(h, k)
  const ring = weekRing(h, done, today, weekStartOf(settings)), p = ring.of ? ring.n / ring.of : 0
  const g = goalOf(h), x = g && countOn(h, today)
  const press = usePress(state === 'later' ? onOpen : onTap, onOpen)
  const what = state === 'done' ? 'done today' : state === 'later' ? 'not due today' : g ? `${x} of ${g.n} ${g.unit}` : 'not done yet'
  return (
    <div className={`hg-tile ${state}`} style={{ '--c': h.color }}>
      <button type="button" className="hg-hit" {...press} aria-label={tr("{h_name}, {what}, {ring_n} of {ring_of} this week{v1}", { h_name: h.name, what, ring_n: ring.n, ring_of: ring.of, v1: h.auto ? ', auto-tracked' : '' })}>
        <span className="hg-ring" aria-hidden="true">
          <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r={R} className="hg-track" />{p > 0 && <circle cx="24" cy="24" r={R} className="hg-arc" strokeDasharray={`${p * C} ${C}`} />}</svg>
          <span className="hg-emoji">{h.icon}</span>
          {state === 'done' && <span className="hg-tick"><Icon name="check" size={12} stroke={3.4} /></span>}
        </span>
        <span className="hg-name">{h.name}</span>
        {(g && state === 'due') || h.auto ? <span className="hg-sub">{g && state === 'due' ? `${x}/${g.n} ${g.unit}` : tr("auto")}</span> : null}
      </button>
      <button type="button" className="hg-more" onClick={onOpen} aria-label={tr("{h_name} details", { h_name: h.name })}><Icon name="chevron" size={14} stroke={2.4} /></button>
    </div>
  )
}

function Fold({ label, n, children }) {
  const [open, setOpen] = useState(false)
  if (!n) return null
  return <>
    <button type="button" className="hg-fold" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span className="grow">{label} · {n}</span><Icon name="chevron" size={16} stroke={2.2} />
    </button>
    {open && children}
  </>
}

/** Today: a compact board of due tiles by part of day, then folded "Done today" and "Not today". Week: every habit's last 7 days. */
export default function HabitGrid({ onOpen, onAdd }) {
  const { habits, habitDone, settings, updateHabit, updateSettings, moveHabit } = useData()
  const { toast } = useUX()
  const toggle = useHabitToggle(), step = useHabitStep()
  const [editing, setEditing] = useState(false)
  const today = dayKey(), week = settings.habitView === 'week'
  const { parts, done, later } = groupHabits(habits, today, { done: habitDone, weekStart: weekStartOf(settings) })

  const tap = h => {
    const was = habitDone(h, today), g = goalOf(h)
    if (h.auto && !was) {
      toast(tr("{h_name} is tracked automatically", { h_name: h.name }), { action: { label: 'Tick anyway', onClick: () => {
        const prev = { done: h.done, counts: h.counts, skip: h.skip, at: h.at }
        toggle(h)
        toast(tr("{h_name} done", { h_name: h.name }), { ms: 3000, action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
      } } })
      return
    }
    if (was && h.auto && !h.done[today]) { toast(tr("{h_name} was tracked automatically", { h_name: h.name })); return }
    const prev = { done: h.done, counts: h.counts, skip: h.skip, at: h.at }
    if (g && !was) step(h)
    else toggle(h)
    const x = g && !was ? countOn(h, today) + 1 : 0
    const text = was ? `${h.name} unticked` : g && x < g.n ? `${h.name} · ${x}/${g.n} ${g.unit}` : `${h.name} done`
    toast(text, { ms: 3000, action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
  }
  const tiles = (list, state) => <div className="hg-grid" style={{ '--n': Math.min(3, list.length) }}>{list.map(h => <Tile key={h.id} h={h} state={state} onTap={() => tap(h)} onOpen={() => onOpen(h.id)} />)}</div>

  if (!habits.length) return <Empty icon="lotus" title={tr("Plant your first habit")} text={tr("Add your own or pick a suggestion below. Consistency beats intensity.")}
    action={<button type="button" className="primary" onClick={onAdd}><Icon name="plus" size={18} stroke={2.4} /> {tr("Add habit")}</button>} />

  return (
    <div className="hg">
      <div className="section-row hg-bar">
        <Segmented options={['Today', 'Week']} value={week ? 'Week' : 'Today'} onChange={v => { setEditing(false); updateSettings({ habitView: v === 'Week' ? 'week' : 'today' }) }} />
        {!week && <span className="grow muted small hg-count">{done.length}/{done.length + parts.reduce((n, g) => n + g.habits.length, 0)} {tr("done")}</span>}
        {!week && <button type="button" className="link" onClick={() => setEditing(e => !e)}>{editing ? tr("Done") : tr("Reorder")}</button>}</div>
      {week ? <HabitWeek onOpen={onOpen} /> : editing
        ? <div className="hg-edit card">{habits.map((h, i) => (
          <div key={h.id} className="hg-row">
            <span className="hg-emoji" aria-hidden="true">{h.icon}</span><span className="grow hg-row-name">{h.name}</span>
            <button type="button" className="icon-btn" disabled={i === 0} onClick={() => moveHabit(h.id, -1)} aria-label={tr("Move {h_name} up", { h_name: h.name })}><Icon name="chevron" size={18} stroke={2.4} className="hg-up" /></button>
            <button type="button" className="icon-btn" disabled={i === habits.length - 1} onClick={() => moveHabit(h.id, 1)} aria-label={tr("Move {h_name} down", { h_name: h.name })}><Icon name="chevron" size={18} stroke={2.4} className="hg-down" /></button>
          </div>))}</div>
        : <>
          {!parts.length && <p className="hg-clear muted">{done.length ? tr("All done for today. Nice and steady.") : tr("Nothing due today. Enjoy the space.")}</p>}
          <div className="hg-parts">{parts.map(g => <div key={g.part} className="hg-part" style={{ '--n': Math.min(3, g.habits.length) }}><h3 className="hg-head">{PART_LABEL[g.part]}</h3>{tiles(g.habits, 'due')}</div>)}</div>
          <Fold label={tr("Done today")} n={done.length}>{tiles(done, 'done')}</Fold>
          <Fold label={tr("Not today")} n={later.length}>{tiles(later, 'later')}</Fold>
        </>}
    </div>
  )
}
