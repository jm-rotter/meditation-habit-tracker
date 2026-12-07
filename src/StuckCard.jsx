import { useEffect, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { haptic, useUX } from './ux.jsx'
import { uid } from './store.js'
import { localAI } from './native.js'
import { wrongScript, useLocalAI } from './ai.js'
import { plusDays } from './taskDates.js'
import { parseSteps, pickStuck, recordSlips, stepsFor, stepsPrompt, waitingDays } from './stuckTasks.js'
import { tr } from './i18n.js'

/** One calm line under Today's tasks about a task that keeps rolling forward, with a kind way out */
export default function StuckCard({ today, act }) {
  const { tasks, settings, updateTask, updateSettings } = useData()
  const { toast } = useUX()
  const ai = useLocalAI()
  const [busy, setBusy] = useState(false)

  // note missed plans (once per day change); the patches are applied lazily from here
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  useEffect(() => { recordSlips(tasks, today).forEach(s => updateTask(s.id, s.patch)) }, [tasks, today]) // eslint-disable-line

  const t = pickStuck(tasks, today, settings.stuckHidden)
  if (!t) return null
  const days = waitingDays(t, today)

  const notNow = () => { updateSettings({ stuckHidden: { ...settings.stuckHidden, [t.id]: plusDays(today, 7) } }); updateTask(t.id, { slipDays: [] }); haptic(8) }
  const breakDown = async () => {
    if (busy) return
    setBusy(true)
    let steps = null
    if (ai.ready) {
      try {
        const p = stepsPrompt(t.title)
        const out = await localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature, maxChars: 400 })
        steps = !wrongScript(out) && parseSteps(out)
      } catch { /* use the template */ }
    }
    setBusy(false)
    const cur = tasksRef.current.find(x => x.id === t.id)
    if (!cur) return // deleted while thinking
    const added = (steps || stepsFor(t.title)).map(title => ({ id: uid(), title, done: false }))
    updateTask(t.id, { subtasks: [...(cur.subtasks || []), ...added], slipDays: [] })
    haptic(14)
    const ids = new Set(added.map(a => a.id))
    toast(tr("Added 3 small steps"), { icon: '🪜', action: { label: 'Undo', onClick: () => {
      const now = tasksRef.current.find(x => x.id === t.id)
      if (now) updateTask(t.id, { subtasks: (now.subtasks || []).filter(x => !ids.has(x.id)) })
    } } })
  }

  return (
    <div className="card stuck-card">
      <div className="stuck-line"><b className="stuck-title">{t.title}</b> {tr("has been waiting {days} day", { days })}{days === 1 ? '' : 's'}</div>
      <div className="stuck-btns">
        <button type="button" className="chip" disabled={busy} onClick={breakDown}>{busy ? tr("Thinking…") : tr("Break it down")}</button>
        <button type="button" className="chip" onClick={() => act('move', { t, day: null })}>{tr("Someday")}</button>
        <button type="button" className="chip" onClick={() => act('remove', t)}>{tr("Let it go")}</button>
        <button type="button" className="link" onClick={notNow}>{tr("Not now")}</button>
      </div>
    </div>
  )
}
