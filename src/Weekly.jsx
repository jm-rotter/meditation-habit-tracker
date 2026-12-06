import { useMemo } from 'react'
import { useData } from './data.jsx'
import { analyze, fmtDur } from './phone.js'
import { evaluateBadges } from './badges.js'
import { suggestHabits } from './suggest.js'
import { autoBlocks, segmentsForDay, totalsOf, TIME_CATS } from './timelog.js'
import { addDays, dayKey, parseKey } from './store.js'
import { MOODS } from './content.js'
import { isNative, shareText } from './native.js'
import Icon from './Icon.jsx'
import { completionsOf } from './taskDates.js'
import { prompts, useCoachAnswer, useLocalAI } from './ai.js'

/** the coach's written take on the week (on-device) */
function CoachTake({ summary }) {
  const ai = useLocalAI()
  const { text, busy, run, stop } = useCoachAnswer()
  if (!ai.ready) return null
  return (
    <div className="card ai-card">
      <div className="row-between"><b><span className="ai-orb sm">✨</span> Coach's take</b>
        {busy ? <button className="link" onClick={stop}>Stop</button> : <button className="link" onClick={() => run(d => prompts.weekly(d, summary))}>{text ? 'Again' : 'Write my review'}</button>}</div>
      {text ? <p className="ai-text">{text}{busy && <span className="caret" />}</p> : <p className="muted small">A short, personal read of your week with one experiment to try next.</p>}
    </div>
  )
}

const keysFor = (endOffset) => Array.from({ length: 7 }, (_, i) => dayKey(addDays(new Date(), i - 6 - endOffset)))
const sumOver = (keys, map) => keys.reduce((s, k) => s + (map[k] || 0), 0)

function Delta({ cur, prev, invert, fmt = v => Math.round(v) }) {
  if (prev == null || (!prev && !cur)) return null
  const diff = cur - prev
  if (Math.abs(diff) < 0.01) return <span className="delta">same as last week</span>
  const good = invert ? diff < 0 : diff > 0
  return <span className={`delta ${good ? 'good' : 'warn'}`}>{diff > 0 ? '▲' : '▼'} {fmt(Math.abs(diff))} vs last week</span>
}

export default function Weekly() {
  const d = useData()
  const cur = keysFor(0), prev = keysFor(7)
  const r = useMemo(() => {
    const med = sumOver(cur, d.minutesByDay), medP = sumOver(prev, d.minutesByDay)
    const foc = sumOver(cur, d.focusByDay), focP = sumOver(prev, d.focusByDay)
    const inWeek = (ts, keys) => keys.includes(dayKey(new Date(ts)))
    // every completion counts, including each completion of a repeating task (see completionsOf)
    const stamps = d.tasks.flatMap(completionsOf)
    const tasks = stamps.filter(ts => inWeek(ts, cur)).length, tasksP = stamps.filter(ts => inWeek(ts, prev)).length
    const moodVals = keys => keys.map(k => d.moods[k]).filter(Boolean)
    const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
    const mood = avg(moodVals(cur)), moodP = avg(moodVals(prev))
    const habitRate = d.habits.length ? cur.reduce((s, k) => s + d.habits.filter(h => d.habitDone(h, k)).length, 0) / (d.habits.length * 7) : null
    const habitRateP = d.habits.length ? prev.reduce((s, k) => s + d.habits.filter(h => d.habitDone(h, k)).length, 0) / (d.habits.length * 7) : null
    const A = analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: d.settings.screenGoal })
    const allBlocks = [...d.time, ...autoBlocks(d.sessions)]
    const timeTotals = {}
    cur.forEach(k => Object.entries(totalsOf(segmentsForDay(allBlocks, k))).forEach(([c, ms]) => { timeTotals[c] = (timeTotals[c] || 0) + ms }))
    const bestDay = cur.reduce((b, k) => ((d.minutesByDay[k] || 0) + (d.focusByDay[k] || 0) > (b ? (d.minutesByDay[b] || 0) + (d.focusByDay[b] || 0) : -1) ? k : b), null)
    const newBadges = evaluateBadges(d).filter(b => b.at && cur.includes(b.at))
    const journal = d.journal.filter(j => cur.includes(j.date)).length
    const ideas = suggestHabits({ habits: d.habits, habitDone: d.habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal, learn: d.suggest, timeWeek: cur.map(k => ({ key: k, totals: totalsOf(segmentsForDay(allBlocks, k)) })), settings: d.settings }).slice(0, 3)
    const daysMeditated = cur.filter(k => d.minutesByDay[k] > 0).length
    return { med, medP, foc, focP, tasks, tasksP, mood, moodP, habitRate, habitRateP, A, timeTotals, bestDay, newBadges, journal, ideas, daysMeditated }
  }, [d]) // eslint-disable-line react-hooks/exhaustive-deps

  const range = `${parseKey(cur[0]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${parseKey(cur[6]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
  const headline = r.daysMeditated >= 5 ? 'A beautifully consistent week.' : r.daysMeditated >= 3 ? 'A solid week. Keep the rhythm going.' : r.med > 0 ? 'Every session counts. Build on it.' : 'A fresh week starts now.'
  const summary = [
    `My week (${range}) in Calm Habits:`,
    `🧘 ${r.med} min meditation on ${r.daysMeditated} days`,
    r.foc ? `🎯 ${fmtDur(r.foc * 60000)} focused` : null,
    r.tasks ? `✅ ${r.tasks} tasks done` : null,
    r.habitRate != null ? `📈 ${Math.round(r.habitRate * 100)}% of habits kept` : null,
    r.A.haveData ? `📱 ${fmtDur(r.A.avgDaily)} screen time/day` : null,
  ].filter(Boolean).join('\n')

  const timeTop = Object.entries(r.timeTotals).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const timeTotal = timeTop.reduce((s, [, v]) => s + v, 0)

  return (
    <div className="weekly">
      <div className="week-hero">
        <span className="med-tag">Weekly review · {range}</span>
        <h2 className="serif">{headline}</h2>
        <div className="week-days">{cur.map(k => <i key={k} className={d.minutesByDay[k] > 0 ? 'on' : ''} title={k}><small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })}</small></i>)}</div>
      </div>

      <div className="stats">
        <div className="card stat-tile"><Icon name="lotus" /><b>{r.med}m</b><span>meditation</span><Delta cur={r.med} prev={r.medP} fmt={v => `${Math.round(v)}m`} /></div>
        <div className="card stat-tile"><Icon name="clock" /><b>{fmtDur(r.foc * 60000)}</b><span>focus</span><Delta cur={r.foc} prev={r.focP} fmt={v => fmtDur(v * 60000)} /></div>
        <div className="card stat-tile"><Icon name="circleCheck" /><b>{r.tasks}</b><span>tasks done</span><Delta cur={r.tasks} prev={r.tasksP} /></div>
        <div className="card stat-tile"><Icon name="check" /><b>{r.habitRate == null ? '–' : `${Math.round(r.habitRate * 100)}%`}</b><span>habits kept</span>{r.habitRate != null && <Delta cur={r.habitRate * 100} prev={r.habitRateP * 100} fmt={v => `${Math.round(v)} pts`} />}</div>
        <div className="card stat-tile"><span className="big-emoji">{r.mood ? MOODS[Math.round(r.mood) - 1][0] : '–'}</span><b>{r.mood ? r.mood.toFixed(1) : '–'}</b><span>average mood</span>{r.mood && r.moodP && <Delta cur={r.mood} prev={r.moodP} fmt={v => v.toFixed(1)} />}</div>
        <div className="card stat-tile"><Icon name="sparkle" /><b>{r.A.haveData ? fmtDur(r.A.avgDaily) : '–'}</b><span>screen time / day</span>{r.A.prevAvgDaily && <Delta cur={r.A.avgDaily} prev={r.A.prevAvgDaily} invert fmt={v => fmtDur(v)} />}</div>
      </div>

      {timeTop.length > 0 && <><h2 className="section">Where your week went</h2>
        <div className="card"><div className="stack">{timeTop.map(([c, ms]) => <i key={c} style={{ width: `${(ms / timeTotal) * 100}%`, background: TIME_CATS[c]?.color }} />)}</div>
          <div className="cat-list">{timeTop.map(([c, ms]) => <div key={c} className="cat-row"><i style={{ background: TIME_CATS[c]?.color }} /><span className="grow">{TIME_CATS[c]?.icon} {c}</span><b>{fmtDur(ms)}</b></div>)}</div></div></>}

      <CoachTake summary={summary} />

      {(r.newBadges.length > 0 || r.journal > 0 || r.A.insights?.length > 0 || (r.bestDay && (d.minutesByDay[r.bestDay] || d.focusByDay[r.bestDay]))) ? <h2 className="section">Highlights</h2> : null}
      <div className="insights">
        {r.bestDay && (d.minutesByDay[r.bestDay] || d.focusByDay[r.bestDay]) ? <div className="card insight good"><span className="insight-emoji">⭐</span><p>Your best day was <b>{parseKey(r.bestDay).toLocaleDateString(undefined, { weekday: 'long' })}</b> with {d.minutesByDay[r.bestDay] || 0} min of meditation and {fmtDur((d.focusByDay[r.bestDay] || 0) * 60000)} of focus.</p></div> : null}
        {r.newBadges.map(b => <div key={b.id} className="card insight good"><span className="insight-emoji">{b.icon}</span><p>You unlocked <b>{b.title}</b>: {b.desc.toLowerCase()}.</p></div>)}
        {r.journal > 0 && <div className="card insight"><span className="insight-emoji">📓</span><p>You wrote {r.journal} journal entr{r.journal === 1 ? 'y' : 'ies'}.</p></div>}
        {r.A.insights?.slice(0, 2).map((x, i) => <div key={i} className={`card insight ${x.tone}`}><span className="insight-emoji">{x.emoji}</span><p>{x.text}</p></div>)}
      </div>

      {r.ideas.length > 0 && <><h2 className="section">For next week</h2>
        <div className="card list-card">{r.ideas.map(s => <div key={s.key} className="row-item"><span className="big-emoji">{s.icon}</span><div className="grow"><b>{s.name}</b><div className="muted small">{s.why}</div></div></div>)}</div>
        <p className="muted small center">Add any of these from the Habits tab.</p></>}

      <button className="ghost share-btn" onClick={() => shareText(summary)}><Icon name="upload" size={18} /> Share my week{!isNative && ' (copies text)'}</button>
    </div>
  )
}
