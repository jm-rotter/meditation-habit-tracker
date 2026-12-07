import { useLayoutEffect, useRef } from 'react'
import { parseKey } from './store.js'

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const shade = s => (s > 0 ? { '--s': Math.max(0.25, s) } : undefined)
const cls = c => `yg-c${c.future ? ' fut' : c.s == null ? ' none' : c.s > 0 ? ' on' : ''}`

/** Week columns of day squares, first weekday on top, scrolled to the newest week.
 *  cells: { k, s (0..1 | null), future }[], 7 per week. With onPick the days are buttons (roving focus, arrow keys). */
export default function YearGrid({ cells, weekStart = 1, size = 14, label, labelOf, picked, onPick }) {
  const ref = useRef(null)
  useLayoutEffect(() => { const el = ref.current; if (el) el.scrollLeft = el.scrollWidth }, [cells.length])
  const cols = []
  for (let i = 0; i < cells.length; i += 7) {
    const week = cells.slice(i, i + 7), first = week.find(c => parseKey(c.k).getDate() === 1)
    cols.push(<span key={`m${i}`} className="yg-m" aria-hidden="true">{first ? parseKey(first.k).toLocaleDateString('en-US', { month: 'short' }) : ''}</span>)
    for (const c of week) cols.push(c)
  }
  const last = cells.findLastIndex(c => !c.future)
  const stop = Math.max(0, picked ? cells.findIndex(c => c.k === picked) : last)
  const move = (e, i) => {
    const j = { ArrowLeft: i - 7, ArrowRight: i + 7, ArrowUp: i - 1, ArrowDown: i + 1 }[e.key]
    if (j == null) return
    e.preventDefault()
    ref.current?.querySelector(`[data-i="${Math.max(0, Math.min(last, j))}"]`)?.focus()
  }
  let n = -1
  return (
    <div className="yg" style={{ '--yg': `${size}px` }}>
      <div className="yg-days" aria-hidden="true"><span />{Array.from({ length: 7 }, (_, i) => <span key={i}>{LETTERS[(weekStart + i) % 7]}</span>)}</div>
      <div className="yg-scroll" ref={ref} role={onPick ? 'group' : 'img'} aria-label={label}>
        <div className="yg-grid">
          {cols.map(c => {
            if (c.type) return c
            const i = ++n
            if (!onPick || c.future) return <i key={c.k} className={cls(c)} style={shade(c.s)} />
            return <button key={c.k} type="button" data-i={i} className={cls(c)} style={shade(c.s)} tabIndex={i === stop ? 0 : -1}
              aria-label={labelOf(c)} aria-pressed={picked === c.k} onClick={() => onPick(picked === c.k ? null : c.k)} onKeyDown={e => move(e, i)} />
          })}
        </div>
      </div>
    </div>
  )
}
