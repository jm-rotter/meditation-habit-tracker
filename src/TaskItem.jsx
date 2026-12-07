import { memo, useRef, useState } from 'react'
import { quadrantOf } from './data.jsx'
import { haptic } from './ux.jsx'
import { fmtDay, fmtTime, repeatLabel } from './taskDates.js'
import Icon from './Icon.jsx'
import MoveSheet from './MoveSheet.jsx'
import { tr } from './i18n.js'


const SWIPE = 84 // px to commit a swipe

/**
 * One task: tap the circle to complete (with a little animation), tap the text to edit.
 * Touch: swipe right to complete, swipe left to open the Move sheet (when `snooze`), vertical scrolling untouched.
 * Mouse/keyboard: right-click (or long-press) the row opens the same sheet.
 */
export const TaskItem = memo(function TaskItem({ t, rounds = 0, today, onOpen, act, snooze = true, hideDay, onFocus, compact, draggable }) {
  const [leaving, setLeaving] = useState(false), [moving, setMoving] = useState(false)
  const row = useRef(null), wrap = useRef(null), g = useRef(null), swiped = useRef(false)
  const q = quadrantOf(t)
  const overdue = !t.done && t.due && t.due < today
  const subs = t.subtasks?.length ? [t.subtasks.filter(s => s.done).length, t.subtasks.length] : null
  const showDay = t.due && !(hideDay && t.due === hideDay)
  const canMove = snooze && !t.done && !compact

  const finish = () => {
    if (t.done) { act('complete', t); return }
    setLeaving(true); haptic(10)
    setTimeout(() => { act('complete', t); setLeaving(false) }, 420)
  }

  // ---- swipe (touch only; pointer events + touch-action: pan-y keep vertical scrolling native)
  const reset = (animate = true) => {
    const el = row.current
    if (!el) return
    el.style.transition = animate ? 'transform .22s cubic-bezier(.2,.9,.3,1)' : ''
    el.style.transform = ''
    wrap.current?.removeAttribute('data-dir'); wrap.current?.classList.remove('armed')
  }
  const down = e => {
    if (e.pointerType !== 'touch' || compact) return
    g.current = { x: e.clientX, y: e.clientY, dx: 0, lock: false, id: e.pointerId }
  }
  const move = e => {
    const s = g.current
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (!s.lock) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g.current = null; return }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return
      s.lock = true
      try { row.current.setPointerCapture(s.id) } catch { /* ignore */ }
      row.current.style.transition = ''
    }
    let d = dx
    if (d < 0 && !canMove) d = Math.max(d / 4, -30) // resist: nothing to do that way
    s.dx = d
    row.current.style.transform = `translateX(${d}px)`
    wrap.current.dataset.dir = d > 0 ? 'done' : 'later'
    const armed = Math.abs(d) > SWIPE
    if (armed !== wrap.current.classList.contains('armed')) { wrap.current.classList.toggle('armed', armed); if (armed) haptic(8) }
  }
  const up = () => {
    const s = g.current
    g.current = null
    if (!s?.lock) return
    swiped.current = true
    setTimeout(() => { swiped.current = false }, 50)
    const el = row.current
    if (s.dx > SWIPE) {
      el.style.transition = 'transform .2s ease-in'
      el.style.transform = 'translateX(110%)'
      setTimeout(() => { reset(false); act('complete', t) }, 190)
    } else if (s.dx < -SWIPE && canMove) { reset(); setMoving(true) }
    else reset()
  }

  return (
    <div ref={wrap} className={`trow-wrap ${compact ? 'compact' : ''}`}>
      {!compact && <>
        <div className="trow-bg done" aria-hidden="true"><Icon name="check" size={20} stroke={2.6} /> {t.done ? tr("Undo") : tr("Done")}</div>
        <div className="trow-bg later" aria-hidden="true">{tr("Move")} <Icon name="calendar" size={18} /></div>
      </>}
      <div ref={row} className={`trow q-${q} ${t.done ? 'done' : ''} ${leaving ? 'leaving' : ''}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { g.current = null; reset() }}
        onContextMenu={canMove ? e => { e.preventDefault(); g.current = null; reset(); haptic(8); setMoving(true) } : undefined}
        draggable={draggable} onDragStart={draggable ? e => e.dataTransfer.setData('text/plain', t.id) : undefined}>
        <button className={`tcheck ${t.done || leaving ? 'on' : ''}`} onClick={finish} aria-label={`${t.done ? 'Mark not done' : 'Complete'}: ${t.title}`} aria-pressed={!!t.done}>
          <Icon name="check" size={compact ? 12 : 14} stroke={3.2} />
        </button>
        <button className="trow-body" onClick={() => { if (!swiped.current) onOpen(t) }}>
          <span className="trow-title">{t.title}</span>
          {!compact && (showDay || t.time || t.repeat || subs || t.est || rounds > 0 || t.tags?.length || t.notes) && (
            <span className="trow-meta">
              {showDay && <span className={`tm ${overdue ? 'late' : t.due === today ? 'now' : ''}`}><Icon name="calendar" size={12} />{fmtDay(t.due, today)}</span>}
              {t.time && <span className="tm"><Icon name="clock" size={12} />{fmtTime(t.time)}</span>}
              {t.repeat && <span className="tm" aria-label={repeatLabel(t.repeat)} title={repeatLabel(t.repeat)}><Icon name="repeat" size={12} /></span>}
              {subs && <span className={`tm ${subs[0] === subs[1] ? 'ok' : ''}`}><Icon name="list" size={12} />{subs[0]}/{subs[1]}</span>}
              {(t.est || rounds > 0) && <span className={`tm ${t.est && rounds >= t.est ? 'ok' : ''}`}><Icon name="target" size={12} />{rounds}{t.est ? `/${t.est}` : ''}</span>}
              {t.notes && <span className="tm"><Icon name="note" size={12} /></span>}
              {t.tags?.map(x => <span key={x} className="tm tagm">#{x}</span>)}
            </span>
          )}
          {compact && t.due && <span className={`tm ${overdue ? 'late' : ''}`}>{fmtDay(t.due, today)}{t.repeat ? ' · 🔁' : ''}</span>}
        </button>
        {onFocus && !t.done && <button className="tfocus" onClick={() => onFocus(t)} aria-label={tr("Focus on {t_title}", { t_title: t.title })}><Icon name="play" size={13} fill stroke={0} /></button>}
      </div>
      {moving && <MoveSheet task={t} onPick={day => { setMoving(false); act('move', { t, day }) }} onClose={() => setMoving(false)} />}
    </div>
  )
})
