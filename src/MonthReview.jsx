import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { weekStartOf } from './habitStats.js'
import { compareMonths, earliestMonth, monthSummary } from './monthStats.js'
import { BADGES } from './badges.js'
import { fmtDur } from './phone.js'
import { dayKey, parseKey } from './store.js'
import { MOODS } from './content.js'
import { isNative, shareText } from './native.js'
import { Empty } from './ui.jsx'
import Icon from './Icon.jsx'

const name = (m, opts) => new Date(m.year, m.month0, 1).toLocaleDateString(undefined, opts)
const shift = (m, n) => { const x = new Date(m.year, m.month0 + n, 1); return { year: x.getFullYear(), month0: x.getMonth() } }
const ord = m => m.year * 12 + m.month0
const pad = n => String(n).padStart(2, '0')

function Delta({ cur, prev, label, fmt = v => Math.round(v) }) {
  if (cur == null || prev == null || (!cur && !prev)) return null
  const diff = cur - prev
  if (Math.abs(diff) < 0.01) return <span className="delta">same as {label}</span>
  return <span className={`delta ${diff > 0 ? 'good' : 'warn'}`}>{diff > 0 ? '▲' : '▼'} {fmt(Math.abs(diff))} vs {label}</span>
}

function HabitRow({ p }) {
  return (
    <div className="row-item" style={{ '--c': p.color || 'var(--accent)' }}>
      <span className="big-emoji" aria-hidden="true">{p.icon}</span>
      <div className="grow" style={{ minWidth: 0 }}>
        <b className="mr-name">{p.name}</b>
        <div className="mr-share" aria-hidden="true"><i style={{ width: `${p.due ? Math.min(1, p.done / p.due) * 100 : 0}%` }} /></div>
        {p.bestRun >= 3 && <div className="muted small">best run {p.bestRun} days</div>}
      </div>
      <b className="small" style={{ flex: 'none' }} aria-label={`${p.done} of ${p.due} days kept`}>{p.done}/{p.due}</b>
    </div>
  )
}

function MoodBar({ counts, month }) {
  const total = counts.reduce((a, b) => a + b, 0)
  const label = `Mood in ${month}: ${counts.map((c, i) => `${MOODS[i][1]} ${c}`).join(', ')}`
  return (
    <div className="card" role="img" aria-label={label}>
      <div className="mr-mood">{counts.map((c, i) => c > 0 && <i key={i} title={`${MOODS[i][1]}: ${c}`} style={{ flexGrow: c, opacity: 0.35 + i * 0.16 }} />)}</div>
      <div className="mr-mood-key" aria-hidden="true">{counts.map((c, i) => <span key={i} className={c ? '' : 'muted'}><span>{MOODS[i][0]}</span><small>{c}</small></span>)}</div>
      <p className="muted small" style={{ margin: '.5rem 0 0' }}>{total} check-in{total === 1 ? '' : 's'}</p>
    </div>
  )
}

/** Insights → Month: the month at a glance, compared with the one before, plus what stood out */
export default function MonthReview({ onGo }) {
  const d = useData()
  const today = dayKey()
  const now = { year: +today.slice(0, 4), month0: +today.slice(5, 7) - 1 }
  const [m, setM] = useState(now)
  const first = useMemo(() => earliestMonth(d, today), [d, today])
  const ws = weekStartOf(d.settings)

  const { s, delta, prevLabel } = useMemo(() => {
    const s = monthSummary(d, { ...m, today, weekStart: ws })
    const p = shift(m, -1)
    // the current month is compared with the same days of last month (Dec 1–6 vs Nov 1–6)
    const lastDay = new Date(p.year, p.month0 + 1, 0).getDate()
    const pToday = s.current ? `${p.year}-${pad(p.month0 + 1)}-${pad(Math.min(+today.slice(8), lastDay))}` : today
    const prev = monthSummary(d, { ...p, today: pToday, weekStart: ws })
    const short = name(p, { month: 'short' })
    return { s, delta: compareMonths(s, prev), prevLabel: s.current ? `${short} 1–${+pToday.slice(8)}` : short }
  }, [d, m, today, ws])

  const month = name(m, { month: 'long' })
  const title = name(m, { month: 'long', year: 'numeric' })
  const atFirst = ord(m) <= ord(first), atNow = ord(m) >= ord(now)
  const rate = s.habitRate ?? 0
  const level = rate >= 0.75 || s.medDays >= 15 ? 2 : rate >= 0.4 || s.medDays >= 6 ? 1 : 0
  const headline = s.current
    ? ['Every bit counts.', 'A rhythm is forming.', 'A steady month so far.'][level]
    : [s.med || s.habitRate ? 'Every bit counted.' : `${month}, in review.`, 'A month with rhythm.', 'A steady month.'][level]

  const habits = s.perHabit.filter(p => p.due > 0 || p.done > 0)
  const topRun = s.perHabit.reduce((b, p) => (p.bestRun > (b?.bestRun || 0) ? p : b), null)
  const badges = s.badgeIds.map(id => BADGES.find(b => b.id === id)).filter(Boolean)
  const day = k => parseKey(k).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })

  const summary = [
    `My month (${title}) in Calm Habits:`,
    `🧘 ${Math.round(s.med)} min meditation on ${s.medDays} day${s.medDays === 1 ? '' : 's'}`,
    s.focusMin ? `🎯 ${fmtDur(s.focusMin * 60000)} focused` : null,
    s.tasks ? `✅ ${s.tasks} tasks done` : null,
    s.habitRate != null ? `📈 ${Math.round(s.habitRate * 100)}% of habits kept` : null,
    s.moodAvg != null ? `${MOODS[Math.round(s.moodAvg) - 1][0]} average mood ${s.moodAvg.toFixed(1)}` : null,
    s.journal ? `📓 ${s.journal} journal entr${s.journal === 1 ? 'y' : 'ies'}` : null,
  ].filter(Boolean).join('\n')

  return (
    <div className="weekly">
      <div className="week-hero">
        <div className="mr-nav">
          <button type="button" aria-label={`Previous month, ${name(shift(m, -1), { month: 'long', year: 'numeric' })}`} disabled={atFirst} onClick={() => setM(shift(m, -1))}>‹</button>
          <span aria-live="polite"><b>{title}</b>{s.current && <small> · so far</small>}</span>
          <button type="button" aria-label={`Next month, ${name(shift(m, 1), { month: 'long', year: 'numeric' })}`} disabled={atNow} onClick={() => setM(shift(m, 1))}>›</button>
        </div>
        <h2 className="serif">{s.empty ? (s.current ? 'A fresh month starts now.' : `${month}, in review.`) : headline}</h2>
      </div>

      {s.empty ? (
        <div className="card">
          <Empty emoji="🌙" title={`Nothing logged in ${month}${s.current ? ' yet' : ''}`}
            text={s.current ? 'Check in, tick a habit or take a few minutes to breathe, and your month fills in here.' : 'Try another month with the arrows above.'} />
          {s.current && onGo && <button type="button" className="ghost share-btn" style={{ marginTop: 0 }} onClick={() => onGo('home')}>Check in on Today</button>}
        </div>
      ) : <>
        <div className="stats">
          <div className="card stat-tile"><Icon name="lotus" /><b>{Math.round(s.med)}m</b><span>meditation · {s.medDays} day{s.medDays === 1 ? '' : 's'}</span><Delta cur={s.med} prev={delta.med == null ? null : s.med - delta.med} label={prevLabel} fmt={v => `${Math.round(v)}m`} /></div>
          <div className="card stat-tile"><Icon name="clock" /><b>{fmtDur(s.focusMin * 60000)}</b><span>focus</span><Delta cur={s.focusMin} prev={delta.focusMin == null ? null : s.focusMin - delta.focusMin} label={prevLabel} fmt={v => fmtDur(v * 60000)} /></div>
          <div className="card stat-tile"><Icon name="circleCheck" /><b>{s.tasks}</b><span>tasks done</span><Delta cur={s.tasks} prev={delta.tasks == null ? null : s.tasks - delta.tasks} label={prevLabel} /></div>
          <div className="card stat-tile"><Icon name="check" /><b>{s.habitRate == null ? '–' : `${Math.round(s.habitRate * 100)}%`}</b><span>habits kept</span>{delta.habitRate != null && <Delta cur={s.habitRate * 100} prev={(s.habitRate - delta.habitRate) * 100} label={prevLabel} fmt={v => `${Math.round(v)} pts`} />}</div>
          <div className="card stat-tile">{s.moodAvg ? <span className="big-emoji" aria-hidden="true">{MOODS[Math.round(s.moodAvg) - 1][0]}</span> : <Icon name="note" />}<b>{s.moodAvg ? s.moodAvg.toFixed(1) : '–'}</b><span>average mood</span>{delta.moodAvg != null && <Delta cur={s.moodAvg} prev={s.moodAvg - delta.moodAvg} label={prevLabel} fmt={v => v.toFixed(1)} />}</div>
          <div className="card stat-tile"><Icon name="note" /><b>{s.journal}</b><span>journal entr{s.journal === 1 ? 'y' : 'ies'}</span><Delta cur={s.journal} prev={delta.journal == null ? null : s.journal - delta.journal} label={prevLabel} /></div>
        </div>

        {habits.length > 0 && <><h2 className="section">Habits in {month}</h2>
          <div className="card list-card">{habits.map(p => <HabitRow key={p.id} p={p} />)}</div></>}

        {s.moodDays > 0 && <><h2 className="section">Mood in {month}</h2><MoodBar counts={s.moodCounts} month={month} /></>}

        {(s.bestDay || badges.length > 0 || topRun?.bestRun >= 2) && <><h2 className="section">Highlights</h2>
          <div className="insights">
            {s.bestDay && <div className="card insight good"><span className="insight-emoji">⭐</span><p>Your best day was <b>{day(s.bestDay)}</b> with {Math.round(d.minutesByDay[s.bestDay] || 0)} min of meditation and {fmtDur((d.focusByDay[s.bestDay] || 0) * 60000)} of focus.</p></div>}
            {topRun?.bestRun >= 2 && <div className="card insight good"><span className="insight-emoji">{topRun.icon}</span><p>Your longest run was <b>{topRun.bestRun} days</b> of {topRun.name}.</p></div>}
            {badges.map(b => <div key={b.id} className="card insight good"><span className="insight-emoji">{b.icon}</span><p>You unlocked <b>{b.title}</b>: {b.desc.toLowerCase()}.</p></div>)}
          </div></>}

        <button type="button" className="ghost share-btn" onClick={() => shareText(summary)}><Icon name="upload" size={18} /> Share my month{!isNative && ' (copies text)'}</button>
      </>}
    </div>
  )
}
