import { useMemo } from 'react'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { haptic } from './ux.jsx'
import { windDown, windDownLabel } from './windDown.js'
import Icon from './Icon.jsx'

// Night belongs to the evening it started on, so 1am is still "tonight".
const nightKey = (now = new Date()) => dayKey(new Date(now.getTime() - 4 * 36e5))

/** One-row evening suggestion above Mind's For you area; hidden by day, when nothing fits, or once dismissed tonight. */
export default function WindDownCard({ start, now = new Date() }) {
  const { sessions, moods, settings, updateSettings } = useData()
  const hour = now.getHours(), night = nightKey(now), mood = moods[hour < 4 ? night : dayKey(now)]
  const pick = useMemo(() => windDown({ now: new Date(2000, 0, 1, hour), mood, sessions }), [hour, mood, sessions])
  if (!pick || settings.windDownOff === night) return null
  return (
    <div className="winddown card">
      <span className="wd-moon" aria-hidden="true">🌙</span>
      <div className="wd-text grow">
        <b>{pick.title}</b>
        <span className="muted small">{windDownLabel(pick)}</span>
      </div>
      <button type="button" className="primary wd-go" onClick={() => { haptic(); start({ ...pick, durations: [pick.minutes] }) }} aria-label={`Start ${pick.title}, ${pick.minutes} minutes`}>Start</button>
      <button type="button" className="icon-btn wd-x" onClick={() => updateSettings({ windDownOff: night })} aria-label="Hide wind-down for tonight"><Icon name="x" size={16} /></button>
    </div>
  )
}
