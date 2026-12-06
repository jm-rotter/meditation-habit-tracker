import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { Toggle } from './ui.jsx'
import { audioCtx } from './audio.js'
import { isNative, phone as nativePhone } from './native.js'
import { HABIT_COLORS } from './content.js'
import { ensureReminderPermission } from './habitReminders.js'
import Icon from './Icon.jsx'

// Starter habits per goal, best first. `native`: needs phone-usage data, so only offered in the app.
const GOALS = [
  { id: 'stress', icon: '🫶', label: 'Feel calmer', habits: [
    { name: 'Meditate', icon: '🧘', auto: 'meditate', sched: 'daily', remind: '08:00' },
    { name: 'Write a few lines', icon: '✍️', auto: 'journal', sched: 'weekly3', remind: '21:30' }] },
  { id: 'sleep', icon: '🌙', label: 'Sleep better', habits: [
    { name: 'Phone-free after midnight', icon: '📵', auto: 'night', sched: 'daily', native: true },
    { name: 'Wind down without screens', icon: '😴', sched: 'daily', remind: '22:00' }] },
  { id: 'focus', icon: '🎯', label: 'Focus deeply', habits: [
    { name: 'Focus for 25 minutes', icon: '🧠', auto: 'focus', sched: 'weekdays', remind: '09:00' }] },
  { id: 'move', icon: '🏃', label: 'Move more', habits: [
    { name: 'Move for 20 minutes', icon: '🏃', sched: 'weekly3', remind: '18:00' }] },
  { id: 'phone', icon: '📱', label: 'Use my phone less', habits: [
    { name: 'Under 3 h of screen time', icon: '⏱️', auto: 'screen', sched: 'daily', native: true },
    { name: 'Phone out of the bedroom', icon: '🛏️', sched: 'daily', remind: '22:30' }] },
  { id: 'organised', icon: '🗂️', label: 'Get organised', habits: [
    { name: 'Finish one important task', icon: '✅', auto: 'task', sched: 'weekdays', remind: '17:00' }] },
]
const DEFAULTS = [
  { name: 'Daily mood check-in', icon: '🙂', auto: 'mood', sched: 'daily', remind: '20:00' },
  { name: 'Meditate', icon: '🧘', auto: 'meditate', sched: 'daily', remind: '08:00' },
]
const SCHEDULES = {
  daily: ['Every day', { type: 'daily' }],
  weekdays: ['Weekdays', { type: 'days', days: [1, 2, 3, 4, 5] }],
  weekly3: ['3× a week', { type: 'weekly', count: 3 }],
}
const AUTO_NOTE = { meditate: 'Ticks itself when you meditate', journal: 'Ticks itself when you journal', night: 'Tracked from your phone use', focus: 'Ticks itself after 25 min of focus', screen: 'Tracked from your phone use', task: 'Ticks itself when you finish a task', mood: 'Ticks itself when you check in' }

/** 2–3 starter habits: the top habit of each chosen goal, then their second picks, then sensible defaults */
function starters(goals) {
  const lists = GOALS.filter(g => goals.includes(g.id)).map(g => g.habits.filter(h => isNative || !h.native))
  const out = []
  for (let i = 0; i < 2; i++) lists.forEach(l => { if (l[i] && out.length < 3) out.push(l[i]) })
  DEFAULTS.forEach(d => { if (out.length < 2 && !out.some(o => o.name === d.name)) out.push(d) })
  return out.map((h, i) => ({ ...h, on: true, remindOn: false, color: HABIT_COLORS[i % HABIT_COLORS.length] }))
}

export default function Onboarding() {
  const { updateSettings, addHabit } = useData()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [goals, setGoals] = useState([])
  const [drafts, setDrafts] = useState([])
  const [usage, setUsage] = useState(false)
  const [denied, setDenied] = useState(false)
  const steps = isNative ? 4 : 3

  useEffect(() => {
    if (step !== 3 || !isNative) return
    const check = () => nativePhone.hasAccess().then(setUsage).catch(() => {})
    check()
    const v = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [step])

  const edit = (i, patch) => setDrafts(l => l.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const toggleRemind = async (i, on) => {
    edit(i, { remindOn: on })
    if (on && !(await ensureReminderPermission())) { edit(i, { remindOn: false }); setDenied(true) }
  }
  const picked = drafts.filter(d => d.on)
  const finish = () => {
    audioCtx()
    picked.forEach(d => addHabit({ name: d.name, icon: d.icon, color: d.color, auto: d.auto || null, schedule: SCHEDULES[d.sched][1], remind: isNative && d.remindOn ? d.remind : null }))
    updateSettings({ name: name.trim(), goals, onboarded: true, ...(picked.some(d => d.auto === 'screen') || goals.includes('phone') ? { screenGoal: 180 } : {}) })
  }
  const next = () => {
    if (step === 1) setDrafts(starters(goals))
    if (step + 1 >= steps) finish(); else setStep(step + 1)
  }

  return (
    <div className="onboard">
      {step > 0 && <button className="link ob-back" onClick={() => setStep(step - 1)}><Icon name="chevron" size={18} className="flip-x" /> Back</button>}
      <div className={`orb-lg idle ${step ? 'small' : ''}`}><span className="ring r1" /><span className="ring r2" /><span className="core" /></div>

      {step === 0 && <>
        <h1 className="serif">Calm Habits</h1>
        <p className="sub">A few calm minutes a day. Check in, keep small habits, focus on what matters, and breathe.</p>
        <div className="feature-list">
          <span>🌱 Habits that can tick themselves off</span>
          <span>🎯 A focus timer for your most important task</span>
          <span>🧘 Guided meditation, breathing and sleep sounds</span>
        </div>
        <input className="center-input" value={name} onChange={e => setName(e.target.value)} placeholder="Your first name (optional)" maxLength={24} aria-label="Your name" onKeyDown={e => e.key === 'Enter' && next()} />
        <button className="primary big" onClick={next}>Get started</button>
        <p className="muted small">Free, no account. Everything stays on this device.</p>
      </>}

      {step === 1 && <>
        <h1 className="serif">{name.trim() ? `What matters to you, ${name.trim()}?` : 'What matters to you?'}</h1>
        <p className="sub">Pick one or two. We’ll suggest a couple of small habits to start with.</p>
        <div className="goal-grid">
          {GOALS.map(g => <button key={g.id} aria-pressed={goals.includes(g.id)} className={`goal-tile ${goals.includes(g.id) ? 'on' : ''}`} onClick={() => setGoals(x => (x.includes(g.id) ? x.filter(y => y !== g.id) : [...x, g.id]))}><span>{g.icon}</span><small>{g.label}</small></button>)}
        </div>
        <button className="primary big" onClick={next}>{goals.length ? 'Continue' : 'Skip for now'}</button>
      </>}

      {step === 2 && <>
        <h1 className="serif">Your starter habits</h1>
        <p className="sub">Small enough to do on a busy day. You can change them any time.</p>
        <div className="ob-habits">
          {drafts.map((d, i) => (
            <div key={d.name} className={`card ob-habit ${d.on ? '' : 'off'}`} style={{ '--c': d.color }}>
              <div className="ob-top">
                <span className="habit-icon">{d.icon}</span>
                <div className="grow"><b>{d.name}</b>{d.auto && <div className="muted small">{AUTO_NOTE[d.auto]}</div>}</div>
                <button className={`check lg ${d.on ? 'on' : ''}`} onClick={() => edit(i, { on: !d.on })} aria-pressed={d.on} aria-label={`${d.on ? 'Skip' : 'Keep'} ${d.name}`}>{d.on && <Icon name="check" size={20} stroke={3} />}</button>
              </div>
              {d.on && <>
                <div className="ob-sched" role="group" aria-label="Schedule">
                  {Object.entries(SCHEDULES).map(([k, [label]]) => <button key={k} className={`chip small-chip ${d.sched === k ? 'on' : ''}`} aria-pressed={d.sched === k} onClick={() => edit(i, { sched: k })}>{label}</button>)}
                </div>
                {isNative && d.auto !== 'night' && d.auto !== 'screen' && <div className="ob-remind">
                  <span className="grow muted small">{d.remindOn ? 'Remind me at' : 'Reminder'}</span>
                  {d.remindOn && <input type="time" value={d.remind || '20:00'} onChange={e => edit(i, { remind: e.target.value })} aria-label={`Reminder time for ${d.name}`} />}
                  <Toggle on={d.remindOn} onChange={on => toggleRemind(i, on)} label={`Reminder for ${d.name}`} />
                </div>}
              </>}
            </div>
          ))}
        </div>
        {denied && <p className="muted small">Notifications are off, so reminders can’t ring. You can allow them later in system settings.</p>}
        <button className="primary big" onClick={next}>{step + 1 >= steps ? (picked.length ? `Start with ${picked.length} habit${picked.length > 1 ? 's' : ''}` : 'Start without habits') : 'Continue'}</button>
      </>}

      {step === 3 && isNative && <>
        <h1 className="serif">Two optional extras</h1>
        <p className="sub">Both stay private on this phone. Skip them now if you like.</p>
        <div className="perms wide">
          <button className={`perm ${usage ? 'ok' : ''}`} onClick={() => !usage && nativePhone.openSettings()}>
            <span className="perm-dot">{usage ? <Icon name="check" size={14} stroke={3} /> : '📱'}</span>
            <div className="grow"><b>Phone insights</b><div className="muted small">{usage ? 'Usage access is on.' : 'Allow usage access to see where your phone time goes and auto-track screen habits.'}</div></div>
          </button>
          <div className="perm ob-coach">
            <span className="ai-orb">✨</span>
            <div className="grow"><b>A private AI coach</b><div className="muted small">Ask for advice, weekly reviews and journal reflections. It runs entirely on your phone. It’s a one-time 1.6 GB download, so set it up on Wi-Fi under <b>Settings → AI coach</b> whenever you like.</div></div>
          </div>
        </div>
        <button className="primary big" onClick={next}>Start my day</button>
      </>}

      <div className="dots" aria-hidden="true">{Array.from({ length: steps }, (_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</div>
    </div>
  )
}
