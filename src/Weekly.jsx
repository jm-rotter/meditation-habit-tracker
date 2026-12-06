import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { weekStartOf } from './habitStats.js'
import { habitWeek, topHabit } from './weeklyStats.js'
import { analyze, fmtDur } from './phone.js'
import { evaluateBadges } from './badges.js'
import { suggestHabits } from './suggest.js'
import { pickOneThing } from './oneThing.js'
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

/** one habit's week: icon, name, 7 dots (done / missed / off-schedule), x/y */
const DOT = { done: 'Done', missed: 'Missed', off: 'Off schedule', future: 'Not yet' }
// done: filled; missed: ring; off: small muted dot (keeps the 7-day rhythm visible); future: dashed ring
const DOT_STYLE = {
  done: { width: 10, height: 10, borderRadius: '50%', background: 'var(--c)' },
  missed: { width: 10, height: 10, borderRadius: '50%', boxSizing: 'border-box', border: '1.5px solid var(--muted)' },
  off: { width: 4, height: 4, borderRadius: '50%', background: 'var(--muted)', opacity: .7 },
  future: { width: 10, height: 10, borderRadius: '50%', boxSizing: 'border-box', border: '1.5px dashed var(--muted)', opacity: .7 },
}
function HabitWeekRow({ p, top }) {
  const label = k => parseKey(k).toLocaleDateString(undefined, { weekday: 'short' })
  return (
    <div className="row-item" style={{ '--c': p.color || 'var(--accent)' }}>
      <span className="big-emoji" aria-hidden="true">{p.icon}</span>
      <div className="grow">
        <b style={{ display: 'flex', alignItems: 'center', gap: '.4rem', minWidth: 0 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>{top && <span className="tag auto" style={{ flex: 'none' }}>most consistent</span>}</b>
        <div role="img" aria-label={p.days.map(x => `${label(x.key)} ${DOT[x.state].toLowerCase()}`).join(', ')} style={{ display: 'flex', gap: 4, marginTop: 6 }}>
          {p.days.map(x => <span key={x.key} title={`${label(x.key)}: ${DOT[x.state]}`} style={{ width: 10, height: 10, flex: 'none', display: 'grid', placeItems: 'center' }}>
            <i style={DOT_STYLE[x.state]} /></span>)}
        </div>
      </div>
      <b className="small" style={{ flex: 'none' }}>{p.due ? `${p.done}/${p.due}` : '–'}</b>
    </div>
  )
}

export default function Weekly() {
  const d = useData()
  const { addHabit, removeHabit, suggestFeedback, updateSettings } = d
  const { toast } = useUX()
  const [added, setAdded] = useState(() => new Set())
  const [skip, setSkip] = useState(0), [later, setLater] = useState(false)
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
    // schedule-aware: only days a habit was actually due count (see weeklyStats.js)
    const ws = weekStartOf(d.settings)
    const hw = habitWeek(d.habits, d.habitDone, cur, { weekStart: ws }), hwP = habitWeek(d.habits, d.habitDone, prev, { weekStart: ws })
    const habitRate = hw.rate, habitRateP = hwP.rate
    const moodDays = cur.filter(k => d.moods[k]).length
    const A = analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: d.settings.screenGoal })
    const allBlocks = [...d.time, ...autoBlocks(d.sessions)]
    const timeTotals = {}
    cur.forEach(k => Object.entries(totalsOf(segmentsForDay(allBlocks, k))).forEach(([c, ms]) => { timeTotals[c] = (timeTotals[c] || 0) + ms }))
    const bestDay = cur.reduce((b, k) => ((d.minutesByDay[k] || 0) + (d.focusByDay[k] || 0) > (b ? (d.minutesByDay[b] || 0) + (d.focusByDay[b] || 0) : -1) ? k : b), null)
    const newBadges = evaluateBadges(d).filter(b => b.at && cur.includes(b.at))
    const ideas = suggestHabits({ habits: d.habits, habitDone: d.habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal, learn: d.suggest, timeWeek: cur.map(k => ({ key: k, totals: totalsOf(segmentsForDay(allBlocks, k)) })), settings: d.settings })
    const daysMeditated = cur.filter(k => d.minutesByDay[k] > 0).length
    return { med, medP, foc, focP, tasks, tasksP, mood, moodP, habitRate, habitRateP, hw, top: topHabit(hw.perHabit), moodDays, A, timeTotals, bestDay, newBadges, ideas, daysMeditated }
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

  const one = later ? null : pickOneThing({ ideas: r.ideas.filter(s => !added.has(s.key)), rate: r.habitRate, skip })
  const addIdea = s => {
    const h = addHabit({ name: s.name, icon: s.icon, color: s.color, auto: s.auto || null, suggestKey: s.key })
    suggestFeedback('add', s.key, h.id)
    // same as Habits' Suggestions: a screen-time idea also sets the limit its habit tracks
    const prevGoal = d.settings.screenGoal
    if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
    setAdded(a => new Set(a).add(s.key)); setSkip(0)
    toast(`Added “${s.name}” to your habits`, { icon: s.icon, action: { label: 'Undo', onClick: () => { removeHabit(h.id); if (s.setGoal) updateSettings({ screenGoal: prevGoal }); setAdded(a => { const n = new Set(a); n.delete(s.key); return n }) } } })
  }
  const dayLetter = k => parseKey(k).toLocaleDateString(undefined, { weekday: 'narrow' })
  const moodStrip = r.moodDays >= 3 && <div role="img" aria-label={`Mood this week: ${cur.map(k => `${parseKey(k).toLocaleDateString(undefined, { weekday: 'short' })} ${d.moods[k] ? MOODS[d.moods[k] - 1]?.[1] || d.moods[k] : 'no entry'}`).join(', ')}`}
    style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', width: '100%', alignSelf: 'stretch', marginTop: '.5rem', textAlign: 'center', lineHeight: 1.1 }}>
    {cur.map(k => <span key={k} title={k} style={{ display: 'grid', justifyItems: 'center', gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: '.8rem', height: '1rem', display: 'grid', placeItems: 'center' }}>{d.moods[k] ? MOODS[d.moods[k] - 1]?.[0] : <i style={{ width: 4, height: 4, borderRadius: '50%', background: 'var(--muted)', opacity: .6 }} />}</span>
      <small className="muted" style={{ fontSize: '.6rem' }}>{dayLetter(k)}</small></span>)}</div>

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
        <div className="card stat-tile"><Icon name="check" /><b>{r.habitRate == null ? '–' : `${Math.round(r.habitRate * 100)}%`}</b><span>habits kept</span>{r.habitRate != null && r.habitRateP != null && <Delta cur={r.habitRate * 100} prev={r.habitRateP * 100} fmt={v => `${Math.round(v)} pts`} />}</div>
        <div className="card stat-tile"><span className="big-emoji">{r.mood ? MOODS[Math.round(r.mood) - 1][0] : '–'}</span><b>{r.mood ? r.mood.toFixed(1) : '–'}</b><span>average mood</span>{r.mood && r.moodP && <Delta cur={r.mood} prev={r.moodP} fmt={v => v.toFixed(1)} />}{moodStrip}</div>
        <div className="card stat-tile"><Icon name="sparkle" /><b>{r.A.haveData ? fmtDur(r.A.avgDaily) : '–'}</b><span>screen time / day</span>{r.A.prevAvgDaily && <Delta cur={r.A.avgDaily} prev={r.A.prevAvgDaily} invert fmt={v => fmtDur(v)} />}</div>
      </div>

      {r.hw.perHabit.length > 0 && <><h2 className="section">Habits this week</h2>
        <div className="card list-card">{r.hw.perHabit.map(p => <HabitWeekRow key={p.id} p={p} top={r.top?.id === p.id && r.hw.perHabit.length > 1} />)}</div></>}

      {timeTop.length > 0 && <><h2 className="section">Where your week went</h2>
        <div className="card"><div className="stack">{timeTop.map(([c, ms]) => <i key={c} style={{ width: `${(ms / timeTotal) * 100}%`, background: TIME_CATS[c]?.color }} />)}</div>
          <div className="cat-list">{timeTop.map(([c, ms]) => <div key={c} className="cat-row"><i style={{ background: TIME_CATS[c]?.color }} /><span className="grow">{TIME_CATS[c]?.icon} {c}</span><b>{fmtDur(ms)}</b></div>)}</div></div></>}

      <CoachTake summary={summary} />

      {(r.newBadges.length > 0 || r.A.insights?.length > 0 || (r.bestDay && (d.minutesByDay[r.bestDay] || d.focusByDay[r.bestDay]))) ? <h2 className="section">Highlights</h2> : null}
      <div className="insights">
        {r.bestDay && (d.minutesByDay[r.bestDay] || d.focusByDay[r.bestDay]) ? <div className="card insight good"><span className="insight-emoji">⭐</span><p>Your best day was <b>{parseKey(r.bestDay).toLocaleDateString(undefined, { weekday: 'long' })}</b> with {d.minutesByDay[r.bestDay] || 0} min of meditation and {fmtDur((d.focusByDay[r.bestDay] || 0) * 60000)} of focus.</p></div> : null}
        {r.newBadges.map(b => <div key={b.id} className="card insight good"><span className="insight-emoji">{b.icon}</span><p>You unlocked <b>{b.title}</b>: {b.desc.toLowerCase()}.</p></div>)}
        {r.A.insights?.slice(0, 1).map((x, i) => <div key={i} className={`card insight ${x.tone}`}><span className="insight-emoji">{x.emoji}</span><p>{x.text}</p></div>)}
      </div>

      {one && <div className="card one-thing">
        <h2 className="section">One thing for next week</h2>
        <div className="row-item"><span className="big-emoji" aria-hidden="true">{one.idea.icon}</span><div className="grow"><b>{one.idea.name}</b><div className="muted small">{one.reason}</div></div></div>
        <div className="one-thing-actions">
          <button type="button" className="primary" onClick={() => addIdea(one.idea)}>Add habit</button>
          {one.more && <button type="button" className="ghost" onClick={() => setSkip(n => n + 1)}>Another</button>}
          <button type="button" className="link" onClick={() => setLater(true)}>Not now</button>
        </div></div>}

      <button className="ghost share-btn" onClick={() => shareText(summary)}><Icon name="upload" size={18} /> Share my week{!isNative && ' (copies text)'}</button>
    </div>
  )
}
