import { useEffect, useState } from 'react'
import { useData } from './data.jsx'
import { Chips } from './ui.jsx'
import { audioCtx } from './audio.js'
import { isNative, phone as nativePhone, setReminder } from './native.js'
import { HABIT_COLORS } from './content.js'
import Icon from './Icon.jsx'

const GOALS = [
  { id: 'stress', icon: '🫶', label: 'Stress less', habit: { name: 'Meditate', icon: '🧘', auto: 'meditate' } },
  { id: 'sleep', icon: '🌙', label: 'Sleep better', habit: { name: 'Phone-free after midnight', icon: '📵', auto: 'night' } },
  { id: 'focus', icon: '🎯', label: 'Focus deeply', habit: { name: 'Focus for 25 minutes', icon: '🧠', auto: 'focus' } },
  { id: 'habits', icon: '🌱', label: 'Build good habits', habit: { name: 'Daily mood check-in', icon: '🙂', auto: 'mood' } },
  { id: 'phone', icon: '📱', label: 'Use my phone less', habit: { name: 'Stay under 3h of screen time', icon: '⏱️', auto: 'screen' } },
  { id: 'organised', icon: '🗂️', label: 'Get organised', habit: { name: 'Finish one Do-first task', icon: '✅', auto: 'task' } },
]

export default function Onboarding() {
  const { updateSettings, addHabit } = useData()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [goals, setGoals] = useState([])
  const [goal, setGoal] = useState(10)
  const [usage, setUsage] = useState(false)
  const steps = isNative ? 5 : 4

  useEffect(() => {
    if (step !== 4 || !isNative) return
    const check = () => nativePhone.hasAccess().then(setUsage).catch(() => {})
    check()
    const v = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [step])

  const finish = () => {
    audioCtx()
    GOALS.filter(g => goals.includes(g.id)).slice(0, 3).forEach((g, i) => addHabit({ ...g.habit, color: HABIT_COLORS[i] }))
    updateSettings({ name: name.trim(), goal, goals, onboarded: true, ...(goals.includes('phone') ? { screenGoal: 180 } : {}) })
  }
  const next = () => (step + 1 >= steps ? finish() : setStep(step + 1))

  return (
    <div className="onboard">
      <div className="orb-lg idle"><span className="ring r1" /><span className="ring r2" /><span className="core" /></div>
      {step === 0 && <>
        <h1 className="serif">Calm Habits</h1>
        <p className="sub">Meditation, focus, habits and a clear view of your time. One calm place.</p>
        <div className="feature-list">
          <span>🧘 Guided sessions, programs and sleep stories</span>
          <span>🎯 Focus timer, day planner and priority matrix</span>
          <span>📈 Habits that track themselves</span>
          <span>📱 Honest insight into your phone use</span>
        </div>
        <button className="primary big" onClick={next}>Get started</button>
      </>}
      {step === 1 && <>
        <h1 className="serif">What should we call you?</h1>
        <input className="center-input" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Your name (optional)" maxLength={24} onKeyDown={e => e.key === 'Enter' && next()} />
        <button className="primary big" onClick={next}>Continue</button>
      </>}
      {step === 2 && <>
        <h1 className="serif">What brings you here?</h1>
        <p className="sub">Pick any. We’ll set up habits that track themselves.</p>
        <div className="goal-grid">
          {GOALS.map(g => <button key={g.id} className={`goal-tile ${goals.includes(g.id) ? 'on' : ''}`} onClick={() => setGoals(x => (x.includes(g.id) ? x.filter(y => y !== g.id) : [...x, g.id]))}><span>{g.icon}</span><small>{g.label}</small></button>)}
        </div>
        <button className="primary big" onClick={next}>{goals.length ? 'Continue' : 'Skip'}</button>
      </>}
      {step === 3 && <>
        <h1 className="serif">Daily meditation goal</h1>
        <p className="sub">Start small. Consistency matters more than length.</p>
        <Chips options={[3, 5, 10, 15, 20]} value={goal} onChange={setGoal} render={m => `${m} min`} />
        <button className="primary big" onClick={next}>Continue</button>
      </>}
      {step === 4 && isNative && <>
        <h1 className="serif">Unlock your insights</h1>
        <p className="sub">Optional. You can change these any time in Settings.</p>
        <div className="perms wide">
          <button className={`perm ${usage ? 'ok' : ''}`} onClick={() => !usage && nativePhone.openSettings()}>
            <span className="perm-dot">{usage ? <Icon name="check" size={14} stroke={3} /> : '1'}</span>
            <div className="grow"><b>Usage access</b><div className="muted small">See where your phone time goes. Stays on this device.</div></div>
          </button>
          <button className="perm" onClick={() => { setReminder(true, '08:00').then(ok => ok && updateSettings({ reminder: true })) }}>
            <span className="perm-dot">2</span>
            <div className="grow"><b>Daily reminder</b><div className="muted small">A gentle nudge at 8:00 am</div></div>
          </button>
        </div>
        <button className="primary big" onClick={next}>Begin</button>
      </>}
      <div className="dots">{Array.from({ length: steps }, (_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</div>
    </div>
  )
}
