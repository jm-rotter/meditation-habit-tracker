import { useState } from 'react'
import { useData } from './data.jsx'
import { Chips } from './ui.jsx'
import { audioCtx } from './audio.js'

export default function Onboarding() {
  const { updateSettings } = useData()
  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [goal, setGoal] = useState(10)
  const finish = () => { audioCtx(); updateSettings({ name: name.trim(), goal, onboarded: true }) }
  return (
    <div className="onboard">
      <div className="orb-lg idle"><span className="ring r1" /><span className="ring r2" /><span className="core" /></div>
      {step === 0 && <>
        <h1 className="serif">Calm Habits</h1>
        <p className="sub">Meditate, build habits, and focus on what matters. All in one calm place.</p>
        <button className="primary big" onClick={() => setStep(1)}>Get started</button>
      </>}
      {step === 1 && <>
        <h1 className="serif">What should we call you?</h1>
        <input className="center-input" autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Your name (optional)" maxLength={24} />
        <button className="primary big" onClick={() => setStep(2)}>Continue</button>
      </>}
      {step === 2 && <>
        <h1 className="serif">Daily meditation goal</h1>
        <p className="sub">Start small. Consistency matters more than length.</p>
        <Chips options={[3, 5, 10, 15, 20]} value={goal} onChange={setGoal} render={m => `${m} min`} />
        <button className="primary big" onClick={finish}>Begin</button>
      </>}
      <div className="dots">{[0, 1, 2].map(i => <i key={i} className={i === step ? 'on' : ''} />)}</div>
    </div>
  )
}
