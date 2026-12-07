import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { audioCtx } from './audio.js'
import { planFromText, EXAMPLES } from './onboardGoals.js'
import { describeRule } from './goalParse.js'
import { HABIT_COLORS } from './content.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const DEFAULTS = [
  { key: 'd-mood', kind: 'habit', name: 'Daily mood check-in', icon: '🙂', auto: 'mood', note: 'Ticks itself when you check in' },
  { key: 'd-med', kind: 'habit', name: 'Meditate', icon: '🧘', auto: 'meditate', note: 'Ticks itself when you meditate' },
]
const THEMES = [['auto', 'Match my phone'], ['light', 'Light'], ['dark', 'Dark']]

export default function Onboarding() {
  const { settings, updateSettings, addHabit, addGoal } = useData()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [off, setOff] = useState([])
  const plan = useMemo(() => (step === 2 ? planFromText(text) : []), [step, text])
  const items = plan.length ? plan : DEFAULTS
  const picked = items.filter(i => !off.includes(i.key))

  const finish = (list, goalTexts) => {
    audioCtx()
    list.forEach((it, n) => {
      const color = HABIT_COLORS[n % HABIT_COLORS.length]
      let habitId
      if (it.kind === 'habit') {
        const days = it.rule?.days
        habitId = addHabit({ name: it.name, icon: it.icon || '🎯', color, auto: it.auto || null, ...(days ? { schedule: { type: 'days', days } } : {}) }).id
        if (it.rule) addGoal({ text: it.rule.text, rule: it.rule, habitId })
      } else addGoal({ text: it.rule.text, rule: it.rule })
    })
    updateSettings({ name: name.trim(), goals: goalTexts, onboarded: true })
  }
  const skip = () => finish([], [])
  const next = () => {
    if (step === 2) finish(picked, plan.length ? picked.map(i => i.text || i.name) : [])
    else setStep(step + 1)
  }
  const addExample = e => setText(t => (t.trim() ? t.replace(/[.\s]*$/, '') + '. ' : '') + e)

  return (
    <div className="onboard">
      {step > 0 && <button type="button" className="link ob-back" onClick={() => setStep(step - 1)}><Icon name="chevron" size={18} className="flip-x" /> {tr("Back")}</button>}
      <div className={`orb-lg idle ${step ? 'small' : ''}`}><span className="ring r1" /><span className="ring r2" /><span className="core" /></div>

      {step === 0 && <>
        <h1 className="serif">{tr("Daylily")}</h1>
        <p className="sub">{tr("A few calm minutes a day. Check in, keep small habits, focus on what matters, and breathe.")}</p>
        <input className="center-input" value={name} onChange={e => setName(e.target.value)} placeholder={tr("Your first name (optional)")} maxLength={24} aria-label={tr("Your name")} onKeyDown={e => e.key === 'Enter' && next()} />
        <div className="ob-theme" role="group" aria-label={tr("Theme")}>
          {THEMES.map(([k, label]) => <button type="button" key={k} className={`chip small-chip ${settings.theme === k ? 'on' : ''}`} aria-pressed={settings.theme === k} onClick={() => updateSettings({ theme: k })}>{label}</button>)}
        </div>
        <button type="button" className="primary big" onClick={next}>{tr("Get started")}</button>
        <button type="button" className="link" onClick={skip}>{tr("Skip setup")}</button>
        <p className="muted small">{tr("Free, no account. Everything stays on this device.")}</p>
      </>}

      {step === 1 && <>
        <h1 className="serif">{tr("What do you want to change?")}</h1>
        <p className="sub">{tr("Say it in your own words. We’ll turn it into goals and habits.")}</p>
        <textarea className="ob-text" rows={4} value={text} onChange={e => setText(e.target.value)} placeholder={tr("Sleep 8 hours. No Instagram before 11am. Meditate every morning.")} aria-label={tr("What do you want to change?")} maxLength={400} />
        <div className="ob-chips" role="group" aria-label={tr("Examples")}>
          {EXAMPLES.map(e => <button type="button" key={e} className="chip small-chip" onClick={() => addExample(e)}>{e}</button>)}
        </div>
        <button type="button" className="primary big" onClick={next}>{text.trim() ? tr("Continue") : tr("Not sure yet")}</button>
        <button type="button" className="link" onClick={skip}>{tr("Skip setup")}</button>
      </>}

      {step === 2 && <>
        <h1 className="serif">{plan.length ? tr("Here’s what we’ll set up") : tr("A gentle start")}</h1>
        <p className="sub">{plan.length ? tr("Untick anything you don’t want. You can change it all later.") : tr("Two small habits to begin with. You can change them any time.")}</p>
        <div className="ob-habits">
          {items.map((it, i) => {
            const on = !off.includes(it.key)
            return (
              <div key={it.key} className={`card ob-habit ${on ? '' : 'off'}`} style={{ '--c': HABIT_COLORS[i % HABIT_COLORS.length] }}>
                <div className="ob-top">
                  <span className="habit-icon">{it.icon || (it.kind === 'goal' ? '🎯' : '🌱')}</span>
                  <div className="grow">
                    <b>{it.kind === 'goal' ? describeRule(it.rule) : it.name}</b>
                    <div className="muted small">{it.note || (it.kind === 'goal' ? tr("Goal, tracked from your phone use") : tr("Habit"))}</div>
                  </div>
                  <button type="button" className={`check lg ${on ? 'on' : ''}`} onClick={() => setOff(o => (on ? [...o, it.key] : o.filter(k => k !== it.key)))} aria-pressed={on} aria-label={`${on ? 'Skip' : 'Keep'} ${it.kind === 'goal' ? describeRule(it.rule) : it.name}`}>{on && <Icon name="check" size={20} stroke={3} />}</button>
                </div>
              </div>
            )
          })}
        </div>
        <button type="button" className="primary big" onClick={next}>{picked.length ? tr("Start with {picked_length} {v1}", { picked_length: picked.length, v1: picked.length > 1 ? 'items' : 'item' }) : tr("Start without any")}</button>
      </>}

      <div className="dots" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} className={i === step ? 'on' : ''} />)}</div>
    </div>
  )
}
