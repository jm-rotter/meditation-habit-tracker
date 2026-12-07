import { useRef } from 'react'
import { useData } from './data.jsx'
import { dayKey, parseKey } from './store.js'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { WEEKDAYS, weekStartOf } from './habitStats.js'
import { amountLabel, countOn, goalOf } from './habitAmount.js'
import { useHabitToggle } from './habitToggle.js'
import { PART_LABEL } from './habitGroups.js'
import { pausedLabel } from './habitRest.js'
import { cellToast, weekRows } from './habitWeek.js'
import { tr } from './i18n.js'

const SAYS = { done: 'done', rest: 'rest day', paused: 'paused', off: 'not scheduled', open: 'not done yet', missed: 'not done' }

/** one long press per row: holding a name or a day opens the detail, and that press doesn't also tap */
function useLongPress(onLong) {
  const t = useRef(null), long = useRef(false)
  const clear = () => clearTimeout(t.current)
  return onTap => ({
    onPointerDown: () => { long.current = false; clear(); t.current = setTimeout(() => { long.current = true; onLong() }, 450) },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onContextMenu: e => e.preventDefault(),
    onClick: () => { clear(); if (!long.current) onTap(); long.current = false },
  })
}

function Row({ h, row, today, onTap, onOpen }) {
  const press = useLongPress(onOpen)
  const paused = pausedLabel(h, today)
  return (
    <div className="hw-row" style={{ '--c': h.color }}>
      <button type="button" className="hw-name" {...press(onOpen)} aria-label={tr("{h_name}, {row_n} of {row_of}{v1}, details", { h_name: h.name, row_n: row.n, row_of: row.of, v1: h.auto ? ', tracked automatically' : '' })}>
        <span className="hw-icon" aria-hidden="true">{h.icon}</span>
        <span className="hw-text"><span className="hw-title">{h.name}</span>{!paused && <span className="hw-count">{row.n}/{row.of}</span>}</span>
      </button>
      {paused ? <span className="hw-paused muted">{paused}</span> : <div className="hw-cells">{row.cells.map(({ k, state }) => {
        const day = WEEKDAYS[parseKey(k).getDay()]
        if (state === 'before') return <span key={k} className="hw-cell before" aria-hidden="true"><i /></span>
        return <button type="button" key={k} className={`hw-cell ${state}${k === today ? ' today' : ''}`} aria-pressed={state === 'done'} {...press(() => onTap(h, k))}
          style={state === 'part' ? { '--p': countOn(h, k) / goalOf(h).n } : undefined}
          aria-label={`${h.name}, ${k === today ? 'today' : day}: ${state === 'part' ? amountLabel(h, k) : SAYS[state]}`}><i>{state === 'done' && <Icon name="check" size={12} stroke={3.4} />}</i></button>
      })}</div>}
    </div>
  )
}

/** every habit and its last 7 days; each day ticks or unticks with Undo */
export default function HabitWeek({ onOpen }) {
  const { habits, habitDone, settings, updateHabit } = useData()
  const { toast } = useUX()
  const toggle = useHabitToggle()
  const today = dayKey()
  const rows = weekRows(habits, today, { done: habitDone, weekStart: weekStartOf(settings) })
  const byId = Object.fromEntries(habits.map(h => [h.id, h]))

  const tap = (h, k) => {
    if (h.auto && !h.done[k]) { toast(tr("{h_name} is tracked automatically", { h_name: h.name })); return }
    const was = habitDone(h, k), prev = { done: h.done, counts: h.counts, skip: h.skip, at: h.at }
    toggle(h, k)
    toast(cellToast(h.name, k, today, !was), { ms: 3000, action: { label: 'Undo', onClick: () => updateHabit(h.id, prev) } })
  }

  return (
    <div className="hw">
      {rows.map((r, i) => {
        const head = i === 0 || rows[i - 1].part !== r.part
        return <div key={r.id}>
          {head && <div className="hw-head"><h3 className="hg-head">{PART_LABEL[r.part]}</h3>
            {i === 0 && <div className="hw-days" aria-hidden="true">{r.cells.map(c => <span key={c.k} className={c.k === today ? 'on' : ''}>{WEEKDAYS[parseKey(c.k).getDay()][0]}</span>)}</div>}</div>}
          <Row h={byId[r.id]} row={r} today={today} onTap={tap} onOpen={() => onOpen(r.id)} />
        </div>
      })}
    </div>
  )
}
