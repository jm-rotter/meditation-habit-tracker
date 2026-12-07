import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { Sheet } from './ui.jsx'
import { haptic, useUX } from './ux.jsx'
import { buildTask } from './taskParse.js'
import { quickSuggest, quickTags, titleRest } from './quickSuggest.js'
import { splitPlan, planThings, parseItem, parseDayPlan } from './dayPlanParse.js'
import { morningPlan } from './planWords.js'
import DayPlanSheet from './DayPlanSheet.jsx'
import { parseCommand } from './command.js'
import { ensureReminderPermission } from './habitReminders.js'
import { fmtDay, fmtTime, keyOf, repeatLabel } from './taskDates.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const CMD_ICON = { move: 'calendar', done: 'check', delete: 'trash', rest: 'moon', pause: 'pause', resume: 'play', rename: 'edit' }
const LISTS = { task: 'tasks', habit: 'habits', goal: 'goals' }

/** apply a parseCommand() result with an Undo toast (quiet: the caller toasts). Returns the undo function,
 *  or null when the target is gone by now ("Couldn't find Gym. Nothing changed."). Also used by the Coach. */
export function useRunCommand() {
  const d = useData()
  const { toast } = useUX()
  return (cmd, { quiet } = {}) => {
    const { type, id, title } = cmd.target
    const item = d[LISTS[type]].find(x => x.id === id)
    if (!item) { toast(tr("Couldn't find {title}. Nothing changed.", { title }), { icon: '🔍' }); return null }
    const prev = Object.fromEntries(Object.keys(cmd.patch || {}).map(k => [k, item[k] ?? null]))
    let undo
    if (type === 'task') {
      if (cmd.kind === 'delete') d.removeTask(id); else d.updateTask(id, cmd.patch)
      undo = () => d.restoreTasks([item])
    } else if (type === 'habit') {
      const at = d.habits.indexOf(item)
      if (cmd.kind === 'delete') { d.removeHabit(id); undo = () => d.restoreHabit(item, at) }
      else { d.updateHabit(id, cmd.patch); undo = () => d.updateHabit(id, prev) }
      if (cmd.patch?.remind) ensureReminderPermission()
    } else if (cmd.kind === 'delete') { const r = d.removeGoal(id); undo = () => d.restoreGoal(r) }
    else { d.updateGoal(id, cmd.patch); undo = () => d.updateGoal(id, prev) }
    haptic(14)
    if (!quiet) toast(cmd.toast, { icon: '✅', action: { label: 'Undo', onClick: () => { undo(); haptic(8) } } })
    return undo
  }
}

const HINTS = ['Pay rent friday 9am every month !', 'Call mom tomorrow 6pm #family', 'Draft proposal !! #work', 'Gym every mon, wed and fri at 7', 'Book dentist in 2 weeks']

/**
 * The capture field: one input, a live preview of what was understood (tap a chip to undo that part),
 * Enter adds and clears for the next task. Used inline (Tasks) and inside the QuickAdd sheet.
 */
export function QuickAddInput({ initialText = '', defaults, autoFocus, onAdded, placeholder = 'Add a task…', big }) {
  const { addTask, tasks, habits, goals } = useData()
  // the Today field in the morning, before anything is timed: invite the whole day in one sentence
  const hintText = defaults?.today && morningPlan(tasks) ? 'Gym at 7, report till lunch…' : placeholder
  const run = useRunCommand()
  const isList = x => /\n/.test(x.trim()) && splitPlan(x).length >= 2 && splitPlan(x).some(l => { const i = parseItem(l); return i.at || i.part }) // a pasted list with times or parts of the day plans it; a plain list stays untimed
  const [text, setText] = useState(isList(initialText) ? '' : initialText)
  const [dayText, setDayText] = useState(isList(initialText) ? initialText : null)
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
  // words that change something that exists ("move gym to 6pm", "done dentist") instead of adding a task
  const cmd = useMemo(() => skip.includes('command') ? null : parseCommand(text, { tasks, habits, goals }), [text, skip, tasks, habits, goals])
  // 2+ things in one go ("report till lunch and maybe run after work") plan the day. Split on the title, so
  // "every mon, wed and fri" stays one thing; counted on the whole text, as the day plan will show it
  const many = useMemo(() => (has && !cmd && planThings(parsed.title).length >= 2 ? parseDayPlan(text, { tasks }).length : 0), [has, cmd, parsed.title, text, tasks])
  useEffect(() => { if (!added) return; const id = setTimeout(() => setAdded(null), 1800); return () => clearTimeout(id) }, [added])

  const submit = e => {
    e?.preventDefault()
    if (cmd) { run(cmd); setText(''); setSkip([]); setPicked(null); input.current?.focus(); return }
    if (many >= 2) { setDayText(text); return }
    if (!t.title) { input.current?.focus(); return }
    const item = addTask(t)
    haptic(14)
    setAdded(item.title); setText(''); setSkip([]); setPicked(null)
    onAdded?.(item)
    input.current?.focus()
  }
  // a pasted list of 2+ lines opens the day plan instead of becoming one messy title
  const onPaste = e => {
    const clip = e.clipboardData?.getData('text') || ''
    if (!isList(clip)) return
    e.preventDefault()
    setDayText(clip)
  }
  const closePlan = () => { setDayText(null); requestAnimationFrame(() => input.current?.focus()) }
  const planned = () => { setText(''); setSkip([]); setPicked(null) }

  const pickSugg = s => {
    const next = [s.title, ...s.tags.map(x => '#' + x)].join(' ') + titleRest(text, parsed.title)
    setText(next); setSkip([]); setPicked({ title: s.title, est: s.est, repeat: s.repeat }); input.current?.focus()
  }
  const pickTag = g => { setText(x => x.replace(/#[^\s#]*$/, '#' + g) + ' '); input.current?.focus() }
  const off = k => { setSkip(s => [...s, k]); input.current?.focus() }
  const q = quadrantOf(t)
  const chips = []
  if (has && !cmd) {
    if (t.due) chips.push(['date', <><Icon name="calendar" size={13} />{fmtDay(t.due, keyOf())}</>])
    if (t.today) chips.push(['plan', <><Icon name="sun" size={13} />{tr("Today")}</>])
    if (t.time) chips.push(['time', <><Icon name="clock" size={13} />{fmtTime(t.time)}</>])
    if (t.repeat) chips.push(['repeat', <><Icon name="repeat" size={13} />{repeatLabel(t.repeat)}</>])
    if (t.urgent || t.important) chips.push(['priority', <><i className={`qdot q-${q}`} />{QUADRANTS[q].title}</>])
    if (t.tags.length) chips.push(['tags', <>{t.tags.map(x => '#' + x).join(' ')}</>])
  }

  return (<>
    <form className={`qa ${big ? 'big' : ''}`} onSubmit={submit}>
      <div className="qa-field">
        <Icon name="plus" size={big ? 22 : 18} stroke={2.4} />
        <input ref={input} value={text} onChange={e => { setText(e.target.value); if (!e.target.value) setPicked(null) }} placeholder={hintText} aria-label={tr("New task")} onPaste={onPaste}
          autoFocus={autoFocus} enterKeyHint="done" autoComplete="off" maxLength={500} />
        {has && <button type="submit" className="qa-go" aria-label={cmd ? cmd.label : many >= 2 ? tr("Plan {many} things as my day", { many }) : tr("Add task")}><Icon name="check" size={18} stroke={2.8} /></button>}
      </div>
      {has && (
        <div className="qa-preview" aria-live="polite">
          {chips.map(([k, c]) => <button type="button" key={k} className={`qa-chip ${k === 'priority' ? `q-${q}` : ''}`} onClick={() => off(k)} aria-label={tr("Remove {k}", { k })} title={tr("Tap to remove")}>{c}<Icon name="x" size={11} stroke={2.4} /></button>)}
          {cmd && <button type="button" className="qa-chip qa-cmd" onClick={() => off('command')} aria-label={tr("{cmd_label}. Tap to add as a new task instead", { cmd_label: cmd.label })} title={tr("Tap to add as a new task instead")}><Icon name={CMD_ICON[cmd.kind]} size={13} /><span>{cmd.label}</span><Icon name="x" size={11} stroke={2.4} /></button>}
          {!cmd && !chips.length && <span className="muted small">{tr("No date · goes to Anytime")}</span>}
          {many >= 2 && <button type="button" className="qa-chip qa-plan" onClick={() => setDayText(text)}><Icon name="calendar" size={13} />{tr("Plan {many} things as my day", { many })}</button>}
        </div>
      )}
      {!cmd && (sugg.length > 0 || tagQ.length > 0) && (
        <div className="qa-sugg" role="group" aria-label={tr("Suggestions")}>
          {tagQ.map(g => <button type="button" key={'#' + g} className="chip small-chip" onClick={() => pickTag(g)} aria-label={tr("Use tag {g}", { g })}>#{g}</button>)}
          {sugg.map(x => <button type="button" key={x.title} className="chip small-chip" onClick={() => pickSugg(x)} aria-label={tr("Use {x_title}", { x_title: x.title })}>{x.title}</button>)}
        </div>
      )}
      {!has && added && <div className="qa-added" role="status"><Icon name="check" size={14} stroke={3} /> {tr("Added “")}{added.length > 40 ? added.slice(0, 39) + '…' : added}”</div>}
      {!has && !added && defaults?.tags?.length > 0 && <div className="qa-hint muted small">{tr("Will be tagged")} {defaults.tags.map(x => '#' + x).join(' ')}</div>}
      {!has && !added && big && !defaults?.tags?.length && <div className="qa-hint muted small">{tr("Try “{hint}”", { hint })}</div>}
    </form>
    {dayText != null && <DayPlanSheet initialText={dayText} onClose={closePlan} onApplied={planned} />}
    </>
  )
}

/** Quick capture sheet. Works standalone (share-to-app, home-screen shortcut, deep link calmhabits://add?text=). */
export default function QuickAdd({ initialText = '', onClose, defaults }) {
  const [n, setN] = useState(0)
  return (
    <Sheet title={n ? tr("Added {n} task{v1}", { n, v1: n > 1 ? 's' : '' }) : tr("Add tasks")} onClose={onClose}>
      <QuickAddInput big autoFocus initialText={initialText} defaults={defaults} onAdded={() => setN(x => x + 1)} placeholder={tr("What’s on your mind?")} />
      <p className="muted small qa-help">{tr("Type dates, times and repeats naturally:")} <b>{tr("tomorrow 5pm")}</b>, <b>{tr("fri")}</b>, <b>{tr("every monday")}</b>. <b>!</b> {tr("important,")} <b>!!</b> {tr("urgent too,")} <b>{tr("#tag")}</b>{tr(". Enter adds and keeps going.")}<br />{tr("Say your day in a sentence (“gym at 7, report till lunch and maybe a run after work”) to plan it.")}<br />{tr("Change things the same way:")} <b>{tr("move gym to 6pm")}</b>, <b>{tr("done dentist")}</b>, <b>{tr("pause reading for 3 days")}</b>.</p>
      <div className="btn-row"><button className="ghost grow" onClick={onClose}>{tr("Done")}</button></div>
    </Sheet>
  )
}
