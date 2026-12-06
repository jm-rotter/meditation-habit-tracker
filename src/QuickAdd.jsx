import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { Sheet } from './ui.jsx'
import { haptic, useUX } from './ux.jsx'
import { buildTask } from './taskParse.js'
import { quickSuggest, quickTags, titleRest } from './quickSuggest.js'
import { buildBatch, isBatch, splitLines } from './brainDump.js'
import { fmtDay, fmtTime, keyOf, repeatLabel } from './taskDates.js'
import Icon from './Icon.jsx'

const HINTS = ['Pay rent friday 9am every month !', 'Call mom tomorrow 6pm #family', 'Draft proposal !! #work', 'Gym every mon, wed and fri at 7', 'Book dentist in 2 weeks']

/**
 * The capture field: one input, a live preview of what was understood (tap a chip to undo that part),
 * Enter adds and clears for the next task. Used inline (Tasks) and inside the QuickAdd sheet.
 */
export function QuickAddInput({ initialText = '', defaults, autoFocus, onAdded, placeholder = 'Add a task…', big }) {
  const { addTask, removeTask, tasks } = useData()
  const { toast } = useUX()
  const startBatch = isBatch(initialText) // a shared/deep-linked list opens as a batch too
  const [text, setText] = useState(startBatch ? '' : initialText)
  const [batch, setBatch] = useState(startBatch ? { text: initialText, removed: new Set() } : null)
  const [skip, setSkip] = useState([])
  const [added, setAdded] = useState(null)
  const input = useRef(null)
  const hint = HINTS[(tasks.length + 1) % HINTS.length]
  const [picked, setPicked] = useState(null) // est/repeat carried over from a tapped suggestion
  const parsed = useMemo(() => buildTask(text, { skip, defaults }), [text, skip, defaults])
  const t = useMemo(() => picked && parsed.title.toLowerCase().startsWith(picked.title.toLowerCase()) ? { ...parsed, est: parsed.est ?? picked.est, repeat: parsed.repeat || picked.repeat } : parsed, [parsed, picked])
  const tagQ = useMemo(() => quickTags(text, tasks), [text, tasks])
  const sugg = useMemo(() => /(?:^|\s)#[^\s#]*$/.test(text) ? [] : quickSuggest(parsed.title, tasks), [text, parsed.title, tasks])
  const has = text.trim().length > 0
  useEffect(() => { if (!added) return; const id = setTimeout(() => setAdded(null), 1800); return () => clearTimeout(id) }, [added])

  const submit = e => {
    e?.preventDefault()
    if (!t.title) { input.current?.focus(); return }
    const item = addTask(t)
    haptic(14)
    setAdded(item.title); setText(''); setSkip([]); setPicked(null)
    onAdded?.(item)
    input.current?.focus()
  }
  // brain dump: a pasted list of 2+ lines becomes a preview of separate tasks instead of one messy title
  const onPaste = e => {
    const clip = e.clipboardData?.getData('text') || ''
    if (!isBatch(clip)) return
    e.preventDefault()
    setBatch({ text: clip, removed: new Set() })
  }
  const endBatch = () => { setBatch(null); requestAnimationFrame(() => input.current?.focus()) }
  const addBatch = tasksToAdd => {
    const items = [...tasksToAdd].reverse().map(x => addTask(x)).reverse() // addTask prepends: add the last line first so the first ends on top
    haptic(14)
    toast(`Added ${items.length} task${items.length > 1 ? 's' : ''}`, { icon: '✅', action: { label: 'Undo', onClick: () => items.forEach(i => removeTask(i.id)) } })
    items.forEach(i => onAdded?.(i))
    endBatch()
  }
  if (batch) return <BatchPreview batch={batch} defaults={defaults} big={big} onChange={setBatch} onAdd={addBatch} onCancel={endBatch} />

  const pickSugg = s => {
    const next = [s.title, ...s.tags.map(x => '#' + x)].join(' ') + titleRest(text, parsed.title)
    setText(next); setSkip([]); setPicked({ title: s.title, est: s.est, repeat: s.repeat }); input.current?.focus()
  }
  const pickTag = g => { setText(x => x.replace(/#[^\s#]*$/, '#' + g) + ' '); input.current?.focus() }
  const off = k => { setSkip(s => [...s, k]); input.current?.focus() }
  const q = quadrantOf(t)
  const chips = []
  if (has) {
    if (t.due) chips.push(['date', <><Icon name="calendar" size={13} />{fmtDay(t.due, keyOf())}</>])
    if (t.today) chips.push(['plan', <><Icon name="sun" size={13} />Today</>])
    if (t.time) chips.push(['time', <><Icon name="clock" size={13} />{fmtTime(t.time)}</>])
    if (t.repeat) chips.push(['repeat', <><Icon name="repeat" size={13} />{repeatLabel(t.repeat)}</>])
    if (t.urgent || t.important) chips.push(['priority', <><i className={`qdot q-${q}`} />{QUADRANTS[q].title}</>])
    if (t.tags.length) chips.push(['tags', <>{t.tags.map(x => '#' + x).join(' ')}</>])
  }

  return (
    <form className={`qa ${big ? 'big' : ''}`} onSubmit={submit}>
      <div className="qa-field">
        <Icon name="plus" size={big ? 22 : 18} stroke={2.4} />
        <input ref={input} value={text} onChange={e => { setText(e.target.value); if (!e.target.value) setPicked(null) }} placeholder={placeholder} aria-label="New task" onPaste={onPaste}
          autoFocus={autoFocus} enterKeyHint="done" autoComplete="off" maxLength={500} />
        {has && <button type="submit" className="qa-go" aria-label="Add task"><Icon name="check" size={18} stroke={2.8} /></button>}
      </div>
      {has && (
        <div className="qa-preview" aria-live="polite">
          {chips.map(([k, c]) => <button type="button" key={k} className={`qa-chip ${k === 'priority' ? `q-${q}` : ''}`} onClick={() => off(k)} aria-label={`Remove ${k}`} title="Tap to remove">{c}<Icon name="x" size={11} stroke={2.4} /></button>)}
          {!chips.length && <span className="muted small">No date · goes to Anytime</span>}
        </div>
      )}
      {(sugg.length > 0 || tagQ.length > 0) && (
        <div className="qa-sugg" role="group" aria-label="Suggestions">
          {tagQ.map(g => <button type="button" key={'#' + g} className="chip small-chip" onClick={() => pickTag(g)} aria-label={`Use tag ${g}`}>#{g}</button>)}
          {sugg.map(x => <button type="button" key={x.title} className="chip small-chip" onClick={() => pickSugg(x)} aria-label={`Use ${x.title}`}>{x.title}</button>)}
        </div>
      )}
      {!has && added && <div className="qa-added" role="status"><Icon name="check" size={14} stroke={3} /> Added “{added.length > 40 ? added.slice(0, 39) + '…' : added}”</div>}
      {!has && !added && defaults?.tags?.length > 0 && <div className="qa-hint muted small">Will be tagged {defaults.tags.map(x => '#' + x).join(' ')}</div>}
      {!has && !added && big && !defaults?.tags?.length && <div className="qa-hint muted small">Try “{hint}”</div>}
    </form>
  )
}

const plural = n => `${n} task${n === 1 ? '' : 's'}`

/** non-tappable chips summarising what a batch line was understood as */
function BatchChips({ t }) {
  const q = quadrantOf(t)
  return (
    <span className="qa-batch-chips">
      {t.due && <span className="qa-chip static"><Icon name="calendar" size={12} />{fmtDay(t.due, keyOf())}</span>}
      {t.today && <span className="qa-chip static"><Icon name="sun" size={12} />Today</span>}
      {t.time && <span className="qa-chip static"><Icon name="clock" size={12} />{fmtTime(t.time)}</span>}
      {t.repeat && <span className="qa-chip static"><Icon name="repeat" size={12} />{repeatLabel(t.repeat)}</span>}
      {(t.urgent || t.important) && <span className={`qa-chip static q-${q}`}><i className={`qdot q-${q}`} />{QUADRANTS[q].title}</span>}
      {t.tags.length > 0 && <span className="qa-chip static">{t.tags.map(x => '#' + x).join(' ')}</span>}
    </span>
  )
}

/** the brain-dump preview: one row per pasted line, remove the ones you don't want, add them all at once */
function BatchPreview({ batch, defaults, big, onChange, onAdd, onCancel }) {
  const rows = useMemo(() => buildBatch(batch.text, { defaults }), [batch.text, defaults])
  const capped = useMemo(() => splitLines(batch.text, Infinity).length > rows.length, [batch.text, rows.length])
  const addBtn = useRef(null), form = useRef(null)
  useEffect(() => { addBtn.current?.focus({ preventScroll: true }) }, [])
  const shown = rows.filter(r => !batch.removed.has(r.key))
  const valid = shown.filter(r => r.task.title)
  const label = valid.length ? `Add ${plural(valid.length)}` : 'Nothing to add'
  const remove = key => {
    const i = shown.findIndex(r => r.key === key)
    onChange({ ...batch, removed: new Set([...batch.removed, key]) })
    requestAnimationFrame(() => { // keep focus in the list: the next row's remove button, else Restore
      const xs = form.current?.querySelectorAll('.qa-batch-row .icon-btn') || []
      ;(xs[Math.min(i, xs.length - 1)] || form.current?.querySelector('.qa-batch-restore'))?.focus()
    })
  }
  const submit = e => { e.preventDefault(); if (valid.length) onAdd(valid.map(r => r.task)) }
  return (
    <form ref={form} className={`qa qa-batch ${big ? 'big' : ''}`} onSubmit={submit} aria-label="Add tasks from a list">
      <div className="qa-batch-head">
        <b>{label}</b>
        {batch.removed.size > 0 && <button type="button" className="qa-batch-restore" onClick={() => onChange({ ...batch, removed: new Set() })}>Restore {batch.removed.size} removed</button>}
      </div>
      {shown.length > 0 ? (
        <ul className="qa-batch-list">
          {shown.map(({ key, line, task }) => (
            <li key={key} className={`qa-batch-row ${task.title ? '' : 'bad'}`}>
              <div className="grow">
                <span className="qa-batch-title">{task.title || 'Needs a title'}</span>
                {task.title ? <BatchChips t={task} /> : <span className="muted small qa-batch-line">“{line}” won’t be added</span>}
              </div>
              <button type="button" className="icon-btn sm" onClick={() => remove(key)} aria-label={`Remove ${task.title || line}`}><Icon name="x" size={15} stroke={2.4} /></button>
            </li>
          ))}
        </ul>
      ) : <p className="muted small qa-batch-empty">You removed every line. Restore them or cancel.</p>}
      {capped && <p className="muted small qa-batch-note">Only the first {rows.length} lines are shown.</p>}
      <div className="btn-row">
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
        <button ref={addBtn} type="submit" className="primary grow" disabled={!valid.length}>{valid.length ? label : 'Add tasks'}</button>
      </div>
    </form>
  )
}

/** Quick capture sheet. Works standalone (share-to-app, home-screen shortcut, deep link calmhabits://add?text=). */
export default function QuickAdd({ initialText = '', onClose, defaults }) {
  const [n, setN] = useState(0)
  return (
    <Sheet title={n ? `Added ${n} task${n > 1 ? 's' : ''}` : 'Add tasks'} onClose={onClose}>
      <QuickAddInput big autoFocus initialText={initialText} defaults={defaults} onAdded={() => setN(x => x + 1)} placeholder="What’s on your mind?" />
      <p className="muted small qa-help">Type dates, times and repeats naturally: <b>tomorrow 5pm</b>, <b>fri</b>, <b>every monday</b>. <b>!</b> important, <b>!!</b> urgent too, <b>#tag</b>. Enter adds and keeps going.<br />Paste a list to add many at once.</p>
      <div className="btn-row"><button className="ghost grow" onClick={onClose}>Done</button></div>
    </Sheet>
  )
}
