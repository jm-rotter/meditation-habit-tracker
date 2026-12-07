import { useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { Sheet } from './ui.jsx'
import { addDays, dayKey, parseKey } from './store.js'
import { trends, fmtSleep, fmtTime } from './sleepLog.js'
import { consistency } from './bedtimeStats.js'
import { nextDayEffects, nightsLogged, sleepDebt, wakeSummary } from './sleepInsights.js'
import { SleepTimes } from './SleepCheckin.jsx'

const H = 3600000
const clock = m => fmtTime(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime())
const week14 = (sleep, today) => Array.from({ length: 14 }, (_, i) => sleep?.[dayKey(addDays(parseKey(today), -i))]).filter(Boolean)
const clock24 = hm => { const [h, m] = hm.split(':').map(Number); return clock(h * 60 + m) }

/** Insights: how you've been sleeping, how steady your bedtime is, and what goes with longer nights. */
export default function SleepTrends() {
  const { sleep, settings, updateSettings, moods, focusByDay, phone, setSleepEntry } = useData()
  const { toast } = useUX()
  const [logDay, setLogDay] = useState(null)
  const today = dayKey()
  const target = settings.sleepTarget || 8
  const t = trends(sleep, { today })
  const debt = sleepDebt(sleep, today, target)
  const effects = nextDayEffects({ sleep, moods, focus: focusByDay, phoneDays: phone.days }, today)
  const woke = wakeSummary(sleep, phone.days, today)
  const nights = nightsLogged(sleep, today)
  const week = Array.from({ length: 7 }, (_, i) => dayKey(addDays(parseKey(today), i - 6)))
  const bedC = consistency(week14(sleep, today))

  const save = (k, r) => {
    const was = sleep[k]
    setSleepEntry(k, { bed: r.bed, wake: r.wake, ms: r.ms, source: 'manual', confirmed: true })
    setLogDay(null)
    toast(was ? `Updated to ${fmtSleep(r.ms)} of sleep` : `Logged ${fmtSleep(r.ms)} of sleep`, { icon: '🌙', action: { label: 'Undo', onClick: () => setSleepEntry(k, was || null) } })
  }

  return (
    <>
      <div className="section-row">
        <h2 className="section">Sleep</h2>
        {t.n30 > 0 && <button type="button" className="link" onClick={() => setLogDay(today)}>Log a night</button>}
      </div>
      {t.n30 === 0
        ? <div className="card sleep-empty">
            <span className="big-emoji" aria-hidden="true">🌙</span>
            <div className="grow"><b>No nights logged yet</b><span className="muted small block">Each morning Today asks how you slept. You can add last night now.</span></div>
            <button type="button" className="primary small-btn" onClick={() => setLogDay(today)}>Log last night</button>
          </div>
        : <div className="card sleep-trends">
            <div className="sleep-bars" role="img" aria-label={`Last 7 nights against your ${target}h goal`}>
              <i className="sleep-goal" style={{ bottom: `calc(1.2rem + (100% - 1.2rem) * ${target / 12})` }} />
              {week.map(k => {
                const ms = sleep[k]?.ms
                return (
                  <button key={k} type="button" className="sleep-bar" onClick={() => setLogDay(k)} aria-label={`${parseKey(k).toLocaleDateString(undefined, { weekday: 'long' })}: ${ms ? fmtSleep(ms) : 'not logged'}. Edit`}>
                    <span className={`fill ${ms && ms >= target * H ? 'ok' : ''}`} style={{ height: `${Math.min(1, (ms || 0) / (12 * H)) * 100}%` }} />
                    <small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</small>
                  </button>
                )
              })}
            </div>
            <div className="stats two sleep-stats">
              <div className="stat-tile"><b>{t.avg7 ? fmtSleep(t.avg7) : '–'}</b><span>7-day average</span></div>
              <div className="stat-tile"><b>{fmtSleep(t.avg30)}</b><span>30-day average</span></div>
              <div className="stat-tile"><b>{bedC ? clock24(bedC.typical) : '–'}</b><span>{bedC ? `bedtime · ${bedC.label}, give or take ${bedC.spreadMin}m` : 'Log a few more nights to see how steady your bedtime is'}</span></div>
              {woke && <div className="stat-tile"><b>{woke.last ?? woke.avg}</b><span>{woke.last != null ? `woke up last night${woke.nights > 1 ? ` · ${woke.avg} a night this week` : ''}` : 'wake-ups a night this week'}</span></div>}
            </div>
            <div className="sleep-links">
              {debt && <p className="small">{debt.text}.</p>}
              <h3 className="sleep-sub">What it changes</h3>
              {effects.map(f => <p key={f.metric} className="small">{f.text}</p>)}
              {!effects.length && <p className="muted small">{nights < 10 ? `${10 - nights} more ${10 - nights === 1 ? 'night' : 'nights'} logged and Insights can show how sleep shapes your days.` : 'No clear pattern between your sleep and your days yet.'}</p>}
            </div>
            <div className="sleep-target">
              <span className="grow">Sleep goal</span>
              <div className="stepper">
                <button type="button" className="icon-btn" onClick={() => updateSettings({ sleepTarget: target - 0.5 })} disabled={target <= 5} aria-label="Lower sleep goal by 30 minutes">−</button>
                <b>{fmtSleep(target * H)}</b>
                <button type="button" className="icon-btn" onClick={() => updateSettings({ sleepTarget: target + 0.5 })} disabled={target >= 11} aria-label="Raise sleep goal by 30 minutes">+</button>
              </div>
            </div>
          </div>}
      {logDay && (
        <Sheet title={logDay === today ? 'Last night' : `Night before ${parseKey(logDay).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}`} onClose={() => setLogDay(null)}>
          <SleepTimes key={logDay} day={logDay} initial={sleep[logDay]?.bed ? sleep[logDay] : null} saveLabel={sleep[logDay] ? 'Update' : 'Save'} onSave={r => save(logDay, r)} />
          {sleep[logDay] && <button type="button" className="link sleep-clear" onClick={() => { const was = sleep[logDay], k = logDay; setSleepEntry(k, null); setLogDay(null); toast('Night removed', { action: { label: 'Undo', onClick: () => setSleepEntry(k, was) } }) }}>Remove this night</button>}
        </Sheet>
      )}
    </>
  )
}
