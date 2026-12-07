import { quoteOfDay } from './content.js'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { grad } from './ui.jsx'
import { MOODS } from './content.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

export default function Complete({ result, item, onDone }) {
  const { streak, todayMinutes, settings, setMood, moods } = useData()
  const [q, by] = quoteOfDay()
  const mood = moods[dayKey()]
  return (
    <div className="player complete" style={{ background: grad(item.hue) }}>
      <div className="stage" style={{ flex: 'none', height: 'auto', marginTop: '10vh' }}>
        <div className="done-badge"><Icon name="check" size={44} stroke={2.4} /></div>
      </div>
      <h1 className="serif">{result.completed ? tr("Well done") : tr("Nice effort")}{settings.name ? `, ${settings.name}` : ''}</h1>
      <p className="sub">{tr("{result_minutes} minute", { result_minutes: result.minutes })}{result.minutes === 1 ? '' : 's'} {tr("of {v1}", { v1: item.title.toLowerCase() })}</p>
      <div className="stat-row">
        <div className="glass stat"><Icon name="flame" fill /> <b>{streak}</b><span>{tr("day streak")}</span></div>
        <div className="glass stat"><Icon name="clock" /> <b>{todayMinutes}</b><span>{tr("min today")}</span></div>
      </div>
      <p className="how">{tr("How do you feel?")}</p>
      <div className="moods">
        {MOODS.map(([e, l], i) => <button key={l} className={`mood glass ${mood === i + 1 ? 'on' : ''}`} onClick={() => setMood(i + 1)} aria-label={l}>{e}</button>)}
      </div>
      <blockquote className="quote">“{q}”<cite>{by}</cite></blockquote>
      <button className="primary big" onClick={onDone}>{tr("Continue")}</button>
    </div>
  )
}
