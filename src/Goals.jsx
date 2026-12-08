// Goals in plain language: type one sentence, read it back, track it automatically (goalParse.js + goalEval.js).
import { useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { Sheet, Empty } from './ui.jsx'
import { useUX, haptic } from './ux.jsx'
import Icon from './Icon.jsx'
import { isNative, phone as nativePhone } from './native.js'
import { dayKey } from './store.js'
import { isDue } from './habitStats.js'
import { parseGoalDetailed, describeRule } from './goalParse.js'
import { checkin } from './goalCheckin.js'
import BlockerSetup, { EnforceGoal } from './Blocker.jsx'
import { goalStatus, goalHistory, statusWord, historyLine } from './goalEval.js'
import { tr } from './i18n.js'

// the sleep log is a separate feature: use it when it's there
const sleepLog = Object.values(import.meta.glob('./sleepLog.js', { eager: true }))[0] || null
export const EXAMPLES = ['No Instagram before 11am', 'Under 1h of YouTube a day', 'Phone down by 10:30pm']
const PHONE_KINDS = new Set(['appLimit', 'appWindow', 'phoneDown'])
let lastSync = 0

/** shared evaluation context + a per-goal status/history reader */
export function useGoals() {
  const d = useData()
  const { phone, habits, habitDone, mergePhone, settings } = d
  // goals track themselves: refresh usage at most every 15 minutes when a goal is on screen
  useEffect(() => {
    if (!isNative || Date.now() - lastSync < 15 * 60000 || !d.goals.length) return
    lastSync = Date.now()
    nativePhone.hasAccess().then(ok => (ok ? nativePhone.getUsage(14).then(mergePhone) : null)).catch(() => {})
  }, [mergePhone, d.goals.length])
  return useMemo(() => {
    const today = dayKey()
    const base = {
      days: phone.days || {}, apps: phone.apps || {}, overrides: phone.overrides || {}, native: isNative, now: Date.now(),
      sleepFor: k => (sleepLog?.sleepFrom && d.sleep ? sleepLog.sleepFrom(d.sleep, k) : sleepLog?.sleepFor?.(k) ?? null),
      wakeFor: k => d.sleep?.[k]?.wake ?? null,
    }
    const ctxOf = g => {
      const h = g.habitId && habits.find(x => x.id === g.habitId)
      if (!h) return base
      const done = k => habitDone(h, k)
      return { ...base, habitDone: done, habitDue: k => done(k) || isDue(h, k, done, { weekStart: settings.weekStartsMonday === false ? 0 : 1, today: k }) }
    }
    const read = g => { const c = ctxOf(g); return { now: goalStatus(g.rule, c, today), hist: goalHistory(g.rule, c, today, 30) } }
    return { today, read }
  }, [phone, habits, habitDone, settings.weekStartsMonday, d.sleep]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** list title: the read-back without the habit hint */
export const goalTitle = r => describeRule(r).replace(/ \(as a habit\)$/, '')
/** one line under a goal: "On track · 20m left · approximate" */
export const statusLine = s => [statusWord(s.status), s.note !== statusWord(s.status) && s.note, s.approx && 'approximate'].filter(Boolean).join(' · ')

/** what the parse means here: plain-words read-back plus any caveat */
function readBack(rule) {
  if (!rule) return null
  const notes = []
  if (PHONE_KINDS.has(rule.kind) && !isNative) notes.push('Phone goals need the Android app to track.')
  else if (rule.missing?.length) notes.push(`${rule.missing.join(', ')} isn’t in your usage data yet, so it’s not tracked yet.`)
  if (rule.kind === 'habit') notes.push('This works best as a habit, so it will be added to your habits too.')
  if (rule.kind === 'sleep' || rule.kind === 'wake') notes.push(sleepLog ? 'Tracked from your sleep log.' : isNative ? 'Estimated from when your screen goes off and on.' : 'Sleep goals need the Android app to track.')
  return { words: describeRule(rule), notes }
}

function GoalInput({ initial = '', label, onSubmit, onCancel, autoFocus, examples }) {
  const { phone } = useData()
  const [text, setText] = useState(initial)
  const { rule, reason } = useMemo(() => parseGoalDetailed(text, phone.apps), [text, phone.apps])
  const rb = readBack(rule)
  const typed = text.trim().length > 2
  const submit = e => { e.preventDefault(); if (rule) { onSubmit(rule); setText('') } }
  return (
    <form className="form goal-form" onSubmit={submit}>
      <label className="field"><b>{label}</b>
        <input value={text} onChange={e => setText(e.target.value)} placeholder={tr("e.g. No TikTok after 9pm")} maxLength={120} autoFocus={autoFocus} enterKeyHint="done" />
      </label>
      {typed && rb && <div className="goal-readback" aria-live="polite"><span className="muted small">{tr("I’ll track")}</span><b>{rb.words}</b>{rb.notes.map(n => <span key={n} className="muted small">{n}</span>)}</div>}
      {typed && !rule && <p className="muted small goal-reason" aria-live="polite">{reason}</p>}
      <div className="btn-row">
        {onCancel && <button type="button" className="ghost grow" onClick={onCancel}>{tr("Cancel")}</button>}
        <button type="submit" className="primary grow" disabled={!rule}>{initial ? tr("Save goal") : rule?.kind === 'habit' ? tr("Add as a habit goal") : tr("Add goal")}</button>
      </div>
      {/* examples double as the empty state's next action */}
      {!text && examples && <div className="chips wrap goal-examples">{EXAMPLES.map(x => <button type="button" key={x} className="chip small-chip" onClick={() => setText(x)}>{x}</button>)}</div>}
    </form>
  )
}

function WeekDots({ days }) {
  return (
    <span className="goal-week" aria-hidden="true">
      {days.slice(-7).map(x => <i key={x.k} className={x.met === true ? 'met' : x.met === false ? 'miss' : ''} />)}
    </span>
  )
}

/** one quiet line under a broken limit goal: keep going, or block the app (opens the Blocker with it already picked) */
export function Checkin({ g, s, today }) {
  const { updateGoal, blocker, updateBlocker, phone } = useData()
  const { toast } = useUX()
  const [blocking, setBlocking] = useState(false)
  const c = checkin(g, s, today)
  if (!c && !blocking) return null
  const block = () => {
    if (!blocker.apps.some(a => a.pkg === c.app)) {
      const prev = blocker.apps
      updateBlocker({ apps: [...prev, { pkg: c.app, label: phone.apps?.[c.app]?.label || c.app, limit: 0 }] })
      toast(tr("Added to your blocker"), { icon: '🛡️', action: { label: 'Undo', onClick: () => updateBlocker({ apps: prev }) } })
    }
    haptic(); setBlocking(true)
  }
  const keep = () => { updateGoal(g.id, { dismissedOn: today }); toast(tr("Okay, keep going"), { icon: '🌱', action: { label: 'Undo', onClick: () => updateGoal(g.id, { dismissedOn: g.dismissedOn ?? null }) } }) }
  return (
    <>
      {c && (
        <div className="goal-checkin" role="status">
          <span className="small">{c.text}</span>
          <span className="goal-checkin-btns">
            <button type="button" className="ghost small-btn" onClick={keep}>{tr("Keep going")}</button>
            {c.canBlock && <button type="button" className="ghost small-btn" onClick={block}>{tr("Block this app")}</button>}
          </span>
        </div>
      )}
      {blocking && <BlockerSetup onClose={() => setBlocking(false)} />}
    </>
  )
}

function GoalItem({ g, info, onEdit }) {
  const { updateGoal, removeGoal, restoreGoal } = useData()
  const { toast } = useUX()
  const words = goalTitle(g.rule)
  const pause = () => {
    updateGoal(g.id, { paused: !g.paused }); haptic()
    toast(g.paused ? tr("Goal resumed") : tr("Goal paused"), { icon: g.paused ? '▶️' : '⏸️', action: { label: 'Undo', onClick: () => updateGoal(g.id, { paused: !!g.paused }) } })
  }
  const remove = () => { const snap = removeGoal(g.id); haptic(); toast(tr("Goal deleted"), { icon: '🗑️', action: { label: 'Undo', onClick: () => restoreGoal(snap) } }) }
  const line = historyLine(info.hist)
  return (
    <div className={`goal-item ${g.paused ? 'paused' : ''}`}>
      <div className="goal-main">
        <span className={`goal-dot ${g.paused ? 'off' : info.now.status}`} aria-hidden="true" />
        <div className="grow">
          <b className="goal-title">{words}</b>
          <span className="muted small block">{g.paused ? tr("Paused") : statusLine(info.now)}</span>
          {!g.paused && line && <span className="muted small goal-hist"><WeekDots days={info.hist.days} />{line}</span>}
        </div>
      </div>
      <EnforceGoal g={g} />
      <div className="goal-actions">
        <button type="button" className="icon-btn sm" onClick={() => onEdit(g.id)} aria-label={tr("Edit goal: {words}", { words })}><Icon name="edit" size={16} /></button>
        <button type="button" className="icon-btn sm" onClick={pause} aria-label={tr("{v1} goal: {words}", { v1: g.paused ? 'Resume' : 'Pause', words })}><Icon name={g.paused ? 'play' : 'pause'} size={16} /></button>
        <button type="button" className="icon-btn sm" onClick={remove} aria-label={tr("Delete goal: {words}", { words })}><Icon name="trash" size={16} /></button>
      </div>
    </div>
  )
}

export default function Goals({ onClose }) {
  const { goals, addGoal, updateGoal, removeGoal, addHabit, removeHabit } = useData()
  const { toast } = useUX()
  const { read } = useGoals()
  const [editing, setEditing] = useState(null)
  const add = rule => {
    let habitId
    if (rule.kind === 'habit') {
      const h = addHabit({ name: rule.name, icon: '🎯', color: '#a78bfa', auto: null, ...(rule.days ? { schedule: { type: 'days', days: rule.days } } : {}) })
      habitId = h.id
    }
    const g = addGoal({ text: rule.text, rule, ...(habitId ? { habitId } : {}) }); haptic()
    toast(habitId ? tr("Added, and “{rule_name}” is now a habit", { rule_name: rule.name }) : tr("Goal added"), { icon: '🎯', action: { label: 'Undo', onClick: () => { removeGoal(g.id); if (habitId) removeHabit(habitId) } } })
  }
  const save = (g, rule) => {
    const prev = { text: g.text, rule: g.rule }
    updateGoal(g.id, { text: rule.text, rule }); setEditing(null)
    toast(tr("Goal updated"), { icon: '✏️', action: { label: 'Undo', onClick: () => updateGoal(g.id, prev) } })
  }
  const active = goals.filter(g => !g.paused), paused = goals.filter(g => g.paused)
  const item = g => (editing === g.id
    ? <div key={g.id} className="goal-item"><GoalInput initial={g.text} label={tr("Edit goal")} autoFocus onSubmit={r => save(g, r)} onCancel={() => setEditing(null)} /></div>
    : <GoalItem key={g.id} g={g} info={read(g)} onEdit={setEditing} />)
  return (
    <Sheet title={tr("Goals")} onClose={onClose} tall>
      <GoalInput label={tr("Say a goal in your own words")} autoFocus={!goals.length} examples={!goals.length} onSubmit={add} />
      {!goals.length && <Empty icon="target" title={tr("No goals yet")} text={tr("Type one above or tap an example. Daylily tracks it from your phone use, sleep and habits.")} />}
      {active.length > 0 && <div className="card list-card goal-list">{active.map(item)}</div>}
      {paused.length > 0 && <>
        <h2 className="section">{tr("Paused")}</h2>
        <div className="card list-card goal-list">{paused.map(item)}</div>
      </>}
    </Sheet>
  )
}
