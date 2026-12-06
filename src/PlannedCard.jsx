// Today: "Planned for you". On the first open after 4am the day arrives arranged (plannedForYou.js):
// up to 3 tasks placed in free time, habits due, goals to watch. Nothing changes until Keep (or the
// user starts working, which keeps it quietly). State: settings.dayPlan (one object for today).
import { useEffect, useMemo, useState } from 'react'
import { useData, quadrantOf } from './data.jsx'
import { useUX, haptic } from './ux.jsx'
import { Sheet } from './ui.jsx'
import { fmtTime } from './taskDates.js'
import { useGoals, goalTitle } from './Goals.jsx'
import { useLocalAI } from './ai.js'
import { localAI } from './native.js'
import { statusWord } from './goalEval.js'
import Icon from './Icon.jsx'
import { useCalendarEvents } from './calendar.js'
import { plannedForYou, shouldOffer, freezePlan, planDay, userPlanned, keepPatches, undoPatches, startedSince, showKept, summaryLine, explainPrompt, cleanSentence } from './plannedForYou.js'

const WHY = { overdue: 'Overdue', due: 'Due today', important: 'Important' }

function useMinute() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 60000)
    const vis = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return now
}

export default function PlannedCard() {
  const d = useData()
  const { tasks, settings, updateSettings, updateTask, goals } = d
  const { toast } = useUX()
  const { read } = useGoals()
  const ai = useLocalAI()
  const now = useMinute()
  const [adjust, setAdjust] = useState(false)
  const st = settings.dayPlan
  const day = planDay(now)
  const { events } = useCalendarEvents(day)
  const data = useMemo(() => ({
    tasks, focus: d.focus, sessions: d.sessions, events, habits: d.habits, habitDone: d.habitDone, settings,
    goals: goals.map(g => ({ id: g.id, title: goalTitle(g.rule), status: read(g).now.status, paused: g.paused })),
  }), [tasks, d.focus, d.sessions, events, d.habits, d.habitDone, settings, goals, read])
  const today = st?.day === day ? st : null
  const offer = shouldOffer(today, data, now)
  const plan = useMemo(() => (offer ? plannedForYou(data, now, today) : null), [offer, data, now, today])

  const keep = (ids, auto = false) => {
    const t = Date.now(), p = plannedForYou(data, t, { ...today, ids: ids || today?.ids || plan.tasks.map(x => x.id) })
    if (!p?.tasks.length) return
    const patches = keepPatches(tasks, p.tasks, p.day)
    const undo = undoPatches(tasks, patches)
    patches.forEach(x => updateTask(x.id, x.patch))
    updateSettings(s => ({ dayPlan: { ...(s.dayPlan || {}), day: p.day, status: 'kept', ids: p.tasks.map(x => x.id), keptAt: t, auto, undo } }))
    if (!auto) haptic(16)
  }

  // first open of the day: freeze today's picks so they never reshuffle under the user
  useEffect(() => {
    if (!day || st?.day === day || userPlanned(data, day)) return
    const p = plannedForYou(data, Date.now())
    if (p) updateSettings({ dayPlan: freezePlan(p, Date.now()) })
  }, [day, st?.day, data, updateSettings])

  // the user started working (a focus round, a task checked off): keep the plan quietly
  const started = offer && today?.status === 'open' && startedSince(data, today.at, plan?.tasks?.map(t => t.id))
  useEffect(() => { if (started) keep(null, true) }, [started]) // eslint-disable-line react-hooks/exhaustive-deps

  // one short sentence from the on-device model, once per day (works fine without it)
  const sig = plan ? plan.tasks.map(t => t.id).join() : ''
  const why = today?.why && today.whyFor === sig ? today.why : ''
  useEffect(() => {
    if (!ai.ready || !plan || why || today?.whyFor === sig) return
    let off = false
    const p = explainPrompt(plan)
    updateSettings(s => ({ dayPlan: { ...s.dayPlan, whyFor: sig } })) // ask once, even if it fails
    localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature, maxChars: 300 })
      .then(out => { const line = cleanSentence(out); if (!off && line) updateSettings(s => ({ dayPlan: { ...s.dayPlan, why: line, whyFor: sig } })) })
      .catch(() => {})
    return () => { off = true }
  }, [ai.ready, sig, why]) // eslint-disable-line react-hooks/exhaustive-deps

  const undoKeep = () => {
    (st.undo || []).forEach(x => updateTask(x.id, x.patch))
    updateSettings(s => ({ dayPlan: { ...s.dayPlan, status: 'open', at: Date.now(), keptAt: null, undo: null } }))
    toast('Plan undone')
  }
  const dismiss = () => {
    const prev = st
    updateSettings(s => ({ dayPlan: { ...s.dayPlan, status: 'dismissed' } }))
    toast('Hidden for today', { action: { label: 'Undo', onClick: () => updateSettings({ dayPlan: prev }) } })
  }

  if (showKept(st, now)) {
    const n = st.ids?.length || 0
    return (
      <div className="card pfy-kept" role="status">
        <span className="pfy-kept-ic" aria-hidden="true"><Icon name="check" size={15} stroke={3} /></span>
        <span className="grow">Day planned<span className="muted"> · {n} {n === 1 ? 'task' : 'tasks'} on the clock</span></span>
        <button type="button" className="link" onClick={undoKeep}>Undo</button>
      </div>
    )
  }
  if (!plan || today?.status !== 'open') return null

  return (
    <section className="card ritual plan-card pfy-card" aria-label="Planned for you">
      <div className="ritual-head">
        <span className="ritual-emoji" aria-hidden="true">🗓️</span>
        <div className="grow"><b>Planned for you</b><div className="muted small">{why || summaryLine({ ...plan, habits: [], goals: [] })}</div></div>
        <button type="button" className="icon-btn sm" onClick={dismiss} aria-label="Not today"><Icon name="x" size={16} /></button>
      </div>
      <ol className="pfy-list">
        {plan.tasks.map(t => (
          <li key={t.id} className="pfy-row">
            <span className="pfy-time">{t.time ? fmtTime(t.time) : 'Later'}</span>
            <span className="grow pfy-title">{t.title}{WHY[t.why] && <span className={`small block ${t.why === 'important' ? 'muted' : 'late'}`}>{WHY[t.why]}</span>}</span>
          </li>
        ))}
      </ol>
      {(plan.habits.length > 0 || plan.goals.length > 0) && (
        <div className="pfy-also muted small">
          {plan.habits.length > 0 && <div className="pfy-line"><b>Habits</b> {plan.habits.map(h => `${h.icon || ''} ${h.name}`.trim()).join(', ')}</div>}
          {plan.goals.length > 0 && <div className="pfy-line"><b>Watch</b> {plan.goals.map(g => `${g.title} (${statusWord(g.status).toLowerCase()})`).join(', ')}</div>}
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="primary grow small-btn" onClick={() => keep()}>Keep plan</button>
        <button type="button" className="ghost small-btn" onClick={() => setAdjust(true)}>Adjust</button>
      </div>
      {adjust && <Adjust plan={plan} tasks={tasks} preview={ids => plannedForYou(data, now, { ...today, ids })} onKeep={ids => { setAdjust(false); keep(ids) }} onClose={() => setAdjust(false)} />}
    </section>
  )
}

/** untick what doesn't belong today; Keep places the rest */
function Adjust({ plan, tasks, preview, onKeep, onClose }) {
  const [off, setOff] = useState([])
  const on = plan.tasks.filter(t => !off.includes(t.id))
  const times = new Map((on.length ? preview(on.map(t => t.id))?.tasks || [] : []).map(t => [t.id, t.time]))
  return (
    <Sheet title="Adjust today’s plan" onClose={onClose}>
      <p className="muted small">Untick anything that can wait. Times are filled in around what’s already on your day.</p>
      <div className="plan-list">
        {plan.tasks.map(t => {
          const sel = !off.includes(t.id), task = tasks.find(x => x.id === t.id)
          return (
            <button type="button" key={t.id} className={`plan-row ${sel ? 'on' : ''}`} aria-pressed={sel} onClick={() => setOff(o => (sel ? [...o, t.id] : o.filter(x => x !== t.id)))}>
              <span className={`plan-tog q-${task ? quadrantOf(task) : 'drop'}`}><Icon name="check" size={13} stroke={3} /></span>
              <span className="grow pfy-title">{t.title}</span>
              <span className="muted small pfy-at">{!sel ? 'Not today' : times.get(t.id) ? fmtTime(times.get(t.id)) : 'Later'}</span>
            </button>
          )
        })}
      </div>
      <div className="btn-row">
        <button type="button" className="primary grow" disabled={!on.length} onClick={() => onKeep(on.map(t => t.id))}>{on.length ? `Keep ${on.length} for today` : 'Pick at least one'}</button>
      </div>
    </Sheet>
  )
}
