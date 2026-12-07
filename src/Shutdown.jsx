import { useMemo, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { Sheet } from './ui.jsx'
import { haptic, useUX } from './ux.jsx'
import { plusDays } from './taskDates.js'
import { dayRecap } from './dayRecap.js'
import { closeDay, closeSum, leftoverWhere, tomorrowPlan, TOP } from './shutdown.js'
import { fmtDur } from './phone.js'
import { MOODS } from './content.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const SHOW = 6
const PROMPT = 'One line about today'
const WHERE = { someday: 'Someday', drop: 'Dropped' }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

/**
 * Close the day, one screen: the day's recap, leftovers with where each will go (Tomorrow unless you
 * change it), tomorrow's top 3 preselected, an optional line for the journal and one button.
 * Everything is applied at once with one Undo.
 */
export default function Shutdown({ today, onClose }) {
  const data = useData()
  const { tasks, moods, settings, updateTask, removeTask, planTasks, restoreTasks, addJournal, removeJournal, updateSettings } = data
  const { toast } = useUX()
  const [over, setOver] = useState({}) // { [taskId]: 'someday' | 'drop' }
  const [manual, setManual] = useState(null) // null = the suggested top 3
  const [note, setNote] = useState('')
  const tmr = plusDays(today, 1)

  const r = useMemo(() => dayRecap(data, today), [data, today])
  const leftovers = r.leftovers
  const plan = useMemo(() => closeDay(leftovers, today, over), [leftovers, today, over])
  // tomorrow as it will be once the leftovers are sorted
  const tp = useMemo(() => {
    const patch = new Map(plan.patches.map(p => [p.id, p.patch])), gone = new Set(plan.drops)
    return tomorrowPlan(tasks.filter(t => !gone.has(t.id)).map(t => (patch.has(t.id) ? { ...t, ...patch.get(t.id) } : t)), today, leftovers.map(t => t.id))
  }, [tasks, plan, today, leftovers])
  const ids = new Set(tp.picks.map(t => t.id))
  const chosen = leftovers.length ? (manual || tp.preselected).filter(id => ids.has(id)) : []
  const shown = tp.picks.filter((t, i) => i < SHOW || chosen.includes(t.id))

  const setOverride = (id, kind) => { setOver(o => { const n = { ...o }; if (n[id] === kind) delete n[id]; else n[id] = kind; return n }); haptic(6) }
  const toggle = id => { haptic(6); setManual(chosen.includes(id) ? chosen.filter(x => x !== id) : chosen.length < TOP ? [...chosen, id] : chosen) }

  const rows = [
    r.done > 0 && ['Done', plural(r.done, 'task')],
    r.habitsDue > 0 && ['Habits', `${r.habitsDone} of ${r.habitsDue}`],
    r.focusMin > 0 && ['Focus', fmtDur(r.focusMin * 60000)],
    r.phoneMs != null && ['Phone', fmtDur(r.phoneMs)],
    MOODS[r.mood - 1] && ['Mood', MOODS[r.mood - 1].join(' ')],
  ].filter(Boolean)

  const close = () => {
    const touched = new Set([...plan.patches.map(p => p.id), ...plan.drops, ...chosen])
    const snaps = tasks.filter(t => touched.has(t.id))
    const prev = { taskShutdown: settings.taskShutdown ?? null, taskShutdownSum: settings.taskShutdownSum ?? null }
    for (const { id, patch } of plan.patches) updateTask(id, patch)
    plan.drops.forEach(removeTask)
    if (chosen.length) planTasks(chosen, tmr)
    const text = leftovers.length ? note.trim() : ''
    const entry = text ? addJournal({ prompt: PROMPT, text, mood: moods?.[today] || null }) : null
    updateSettings(closeSum(settings, today, { ...plan.counts, planned: chosen.length }))
    haptic(18)
    toast(tr("Day closed"), {
      icon: '🌙', ms: 8000,
      action: { label: 'Undo', onClick: () => { restoreTasks(snaps); if (entry) removeJournal(entry.id); updateSettings(prev); haptic(8) } },
    })
    onClose()
  }

  return (
    <Sheet title={tr("Close the day")} onClose={onClose} tall={leftovers.length > 0}>
      <div className="sd">
        {rows.length > 0
          ? <dl className="sd-recap">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          : <p className="muted">{r.line}</p>}

        {leftovers.length > 0 && <>
          <h3 className="sd-h">{plural(leftovers.length, 'task')} {tr("left")}</h3>
          <ul className="sd-list">
            {leftovers.map(t => {
              const o = over[t.id]
              return (
                <li key={t.id} className="sd-row">
                  <div className="grow">
                    <span className="sd-t">{t.title}</span>
                    <span className="small muted block">{o ? WHERE[o] : leftoverWhere(t, today) === 'next' ? tr("Next time") : tr("Tomorrow")}</span>
                  </div>
                  {!t.repeat && <>
                    <button type="button" className="chip sd-act" aria-pressed={o === 'someday'} aria-label={tr("Someday: {t_title}", { t_title: t.title })} onClick={() => setOverride(t.id, 'someday')}>{tr("Someday")}</button>
                    <button type="button" className="chip sd-act" aria-pressed={o === 'drop'} aria-label={tr("Drop: {t_title}", { t_title: t.title })} onClick={() => setOverride(t.id, 'drop')}>{tr("Drop")}</button>
                  </>}
                </li>
              )
            })}
          </ul>
        </>}

        {leftovers.length > 0 && shown.length > 0 && <>
          <h3 className="sd-h">{tr("Add to tomorrow")}{tp.load > 0 && <span className="muted small">{tr(" · {tp_load} already on it", { tp_load: tp.load })}</span>}</h3>
          <div className="plan-list" role="group" aria-label={tr("Add to tomorrow")}>
            {shown.map(t => {
              const on = chosen.includes(t.id), full = !on && chosen.length >= TOP
              return (
                <button type="button" key={t.id} className={`plan-row ${on ? 'on' : ''}`} aria-pressed={on} disabled={full} onClick={() => toggle(t.id)}>
                  <span className={`plan-tog q-${quadrantOf(t)}`}><Icon name="check" size={13} stroke={3} /></span>
                  <span className="grow"><span className="sd-t">{t.title}</span></span>
                </button>
              )
            })}
          </div>
        </>}

        {leftovers.length > 0 && <label className="field">
          <b>{PROMPT}</b>
          <input value={note} onChange={e => setNote(e.target.value)} maxLength={280} placeholder={tr("Optional")} />
        </label>}

        <div className="btn-row sd-foot">
          <button type="button" className="primary grow small-btn" onClick={close}><Icon name="moon" size={15} /> {tr("Close the day")}</button>
        </div>
      </div>
    </Sheet>
  )
}
