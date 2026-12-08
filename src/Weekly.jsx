import { useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { weekStartOf } from './habitStats.js'
import { comparePeriods, defaultOffset, earliestKey, firstOffset, highlight, periodKeys, periodSummary, pickTiles, prevKeys } from './monthStats.js'
import { analyze, fmtDur } from './phone.js'
import { suggestHabits } from './suggest.js'
import { ideaCardPicks, pickOneThing } from './oneThing.js'
import { prompts, useCoachAnswer, useLocalAI } from './ai.js'
import { dayKey, parseKey } from './store.js'
import { MOODS } from './content.js'
import { isNative, shareText } from './native.js'
import { Empty, Segmented } from './ui.jsx'
import Awards from './Awards.jsx'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

// Insights → Review: one layout for a calendar week or month (headline, up to 4 tiles, habits, one highlight, share).
const RANGES = ['Week', 'Month']
const fmtDay = (k, o) => parseKey(k).toLocaleDateString(undefined, o)
const span = keys => {
  const a = parseKey(keys[0]), b = parseKey(keys[keys.length - 1])
  return `${fmtDay(keys[0], { month: 'short', day: 'numeric' })} – ${fmtDay(keys[keys.length - 1], a.getMonth() === b.getMonth() ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`
}
const titleOf = (range, keys) => (range === 'Week' ? span(keys) : fmtDay(keys[0], { month: 'long', year: 'numeric' }))
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** the change against the previous period; what it compares with is said once, under the tiles */
function Delta({ cur, prev, label, fmt = v => Math.round(v) }) {
  if (cur == null || prev == null || (!cur && !prev)) return null
  const diff = cur - prev
  if (Math.abs(diff) < 0.01) return <span className="delta">{tr("same")}<span className="sr-only"> {tr("as {label}", { label })}</span></span>
  return <span className={`delta ${diff > 0 ? 'good' : 'warn'}`}>{diff > 0 ? '▲' : '▼'} {fmt(Math.abs(diff))}<span className="sr-only"> {tr("vs {label}", { label })}</span></span>
}

/** tile id -> [icon, value, label, current, change, format of the change] */
const TILES = {
  habits: (s, c) => [<Icon name="check" />, `${Math.round(s.habitRate * 100)}%`, 'habits kept', s.habitRate * 100, c.habitRate == null ? null : c.habitRate * 100, v => `${Math.round(v)} pts`],
  focus: (s, c) => [<Icon name="clock" />, fmtDur(s.focusMin * 60000), 'focus', s.focusMin, c.focusMin, v => fmtDur(v * 60000)],
  tasks: (s, c) => [<Icon name="circleCheck" />, s.tasks, 'tasks done', s.tasks, c.tasks],
  med: (s, c) => [<Icon name="lotus" />, `${Math.round(s.med)}m`, 'meditation', s.med, c.med, v => `${Math.round(v)}m`],
  mood: (s, c) => [<span className="big-emoji" aria-hidden="true">{MOODS[Math.round(s.moodAvg) - 1][0]}</span>, s.moodAvg.toFixed(1), 'average mood', s.moodAvg, c.moodAvg, v => v.toFixed(1)],
  journal: (s, c) => [<Icon name="note" />, s.journal, s.journal === 1 ? 'journal entry' : 'journal entries', s.journal, c.journal],
}

const DOT = { done: 'done', missed: 'missed', off: 'off schedule', future: 'not yet' }
/** one habit: dots for the 7 days of a week, a bar for a month; x/y kept */
function HabitRow({ p, week }) {
  return (
    <div className="row-item" style={{ '--c': p.color || 'var(--accent)' }}>
      <span className="big-emoji" aria-hidden="true">{p.icon}</span>
      <div className="grow">
        <b className="mr-name">{p.name}</b>
        {week ? <div className="rv-dots" role="img" aria-label={p.days.map(x => `${fmtDay(x.key, { weekday: 'short' })} ${DOT[x.state]}`).join(', ')}>
          {p.days.map(x => <span key={x.key} title={`${fmtDay(x.key, { weekday: 'short' })}: ${DOT[x.state]}`}><i className={x.state} /></span>)}
        </div> : <div className="mr-share" aria-hidden="true"><i style={{ width: `${p.due ? Math.min(1, p.done / p.due) * 100 : 0}%` }} /></div>}
      </div>
      <b className="small" style={{ flex: 'none' }} aria-label={tr("{p_done} of {p_due} days kept", { p_done: p.done, p_due: p.due })}>{p.done}/{p.due}</b>
    </div>
  )
}

/** the coach's three-line take on the week (on-device model only) */
function CoachTake({ summary }) {
  const ai = useLocalAI()
  const { text, busy, run, stop } = useCoachAnswer()
  if (!ai.ready) return null
  return (
    <div className="card ai-card">
      <div className="row-between"><b><span className="ai-orb sm"><Icon name="sparkle" size={14} /></span> {tr("Coach's take")}</b>
        {busy ? <button type="button" className="link" onClick={stop}>{tr("Stop")}</button> : <button type="button" className="link" onClick={() => run(d => prompts.weekly(d, summary))}>{text ? tr("Again") : tr("Write my review")}</button>}</div>
      {text ? <p className="ai-text">{text}{busy && <span className="caret" />}</p> : <p className="muted small">{tr("Three lines on your week, with one experiment to try next.")}</p>}
    </div>
  )
}

/** one suggested habit for next week, never the one the Habits Idea card shows now; nothing qualifies, nothing shows */
function OneThing({ rate }) {
  const d = useData()
  const { addHabit, removeHabit, suggestFeedback, updateSettings } = d
  const { toast } = useUX()
  const [added, setAdded] = useState(() => new Set())
  const [skip, setSkip] = useState(0), [later, setLater] = useState(false)
  const { ideas, shown } = useMemo(() => {
    const A = analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: d.settings.screenGoal })
    const ideas = suggestHabits({ habits: d.habits, habitDone: d.habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal, learn: d.suggest, settings: d.settings })
    return { ideas, shown: ideaCardPicks(d, A, dayKey())[0]?.key }
  }, [d])
  const one = later ? null : pickOneThing({ ideas: ideas.filter(s => !added.has(s.key)), rate, skip, shown })
  if (!one) return null
  const add = s => {
    const h = addHabit({ name: s.name, icon: s.icon, color: s.color, auto: s.auto || null, suggestKey: s.key })
    suggestFeedback('add', s.key, h.id)
    // a screen-time idea also sets the limit its habit tracks
    const prevGoal = d.settings.screenGoal
    if (s.setGoal) updateSettings({ screenGoal: s.setGoal })
    setAdded(a => new Set(a).add(s.key)); setSkip(0)
    toast(tr("Added “{s_name}” to your habits", { s_name: s.name }), { icon: s.icon, action: { label: 'Undo', onClick: () => { removeHabit(h.id); if (s.setGoal) updateSettings({ screenGoal: prevGoal }); setAdded(a => { const n = new Set(a); n.delete(s.key); return n }) } } })
  }
  return (
    <div className="card one-thing">
      <h2 className="section">{tr("One thing for next week")}</h2>
      <div className="row-item"><span className="big-emoji" aria-hidden="true">{one.idea.icon}</span><div className="grow"><b>{one.idea.name}</b><div className="muted small">{one.reason}</div></div></div>
      <div className="one-thing-actions">
        <button type="button" className="primary" onClick={() => add(one.idea)}>{tr("Add habit")}</button>
        {one.more && <button type="button" className="ghost" onClick={() => setSkip(n => n + 1)}>{tr("Another")}</button>}
        <button type="button" className="link" onClick={() => setLater(true)}>{tr("Not now")}</button>
      </div>
    </div>
  )
}

export default function Review({ initial = 'Week', go }) {
  const d = useData()
  const today = dayKey(), weekStart = weekStartOf(d.settings)
  const opts = { today, weekStart }
  const earliest = useMemo(() => earliestKey(d, today), [d, today])
  const startAt = r => defaultOffset(r.toLowerCase(), { ...opts, first: firstOffset(r.toLowerCase(), earliest, opts) })
  const [range, setRange] = useState(RANGES.includes(initial) ? initial : 'Week')
  const [off, setOff] = useState(() => startAt(range))
  const week = range === 'Week', r = range.toLowerCase(), unit = r
  const pick = v => { setRange(v); setOff(startAt(v)) }

  const { keys, s, change } = useMemo(() => {
    const { keys } = periodKeys(r, off, opts)
    const s = periodSummary(d, keys, opts)
    return { keys, s, change: comparePeriods(s, periodSummary(d, prevKeys(r, off, opts), opts)) }
  }, [d, r, off, today, weekStart]) // eslint-disable-line react-hooks/exhaustive-deps

  const first = firstOffset(r, earliest, opts)
  const title = titleOf(range, keys)
  const prevLabel = s.current ? `the same days last ${unit}` : titleOf(range, periodKeys(r, off - 1, opts).keys)
  const tiles = pickTiles(s, r)
  const compared = tiles.some(id => TILES[id](s, change)[4] != null)
  const rate = s.habitRate ?? 0, medShare = s.elapsed ? s.medDays / s.elapsed : 0
  const level = rate >= 0.75 || medShare >= 0.5 ? 2 : rate >= 0.4 || medShare >= 0.2 ? 1 : 0
  const headline = s.empty ? (s.current ? `A fresh ${unit} starts now.` : `A quiet ${unit}.`)
    : s.current ? ['Every bit counts.', 'A rhythm is forming.', `A steady ${unit} so far.`][level]
      : ['Every bit counted.', `A ${unit} with rhythm.`, `A steady ${unit}.`][level]
  const habits = s.perHabit.filter(p => p.due > 0 || p.done > 0)
  const hi = highlight(s)

  const summary = [
    `My ${unit} (${title}) in Daylily:`,
    s.med ? `🧘 ${Math.round(s.med)} min meditation on ${plural(s.medDays, 'day')}` : null,
    s.focusMin ? `🎯 ${fmtDur(s.focusMin * 60000)} focused` : null,
    s.tasks ? `✅ ${s.tasks} tasks done` : null,
    s.habitRate != null ? `📈 ${Math.round(s.habitRate * 100)}% of habits kept` : null,
    !week && s.moodAvg != null ? `${MOODS[Math.round(s.moodAvg) - 1][0]} average mood ${s.moodAvg.toFixed(1)}` : null,
    !week && s.journal ? `📓 ${plural(s.journal, 'journal entry', 'journal entries')}` : null,
  ].filter(Boolean).join('\n')

  const near = k => titleOf(range, periodKeys(r, off + k, opts).keys)
  const dayText = k => {
    const parts = [d.minutesByDay[k] > 0 && `${Math.round(d.minutesByDay[k])} min of meditation`, d.focusByDay[k] > 0 && `${fmtDur(d.focusByDay[k] * 60000)} of focus`].filter(Boolean)
    return <p>{tr("Your best day was")} <b>{fmtDay(k, week ? { weekday: 'long' } : { weekday: 'long', month: 'short', day: 'numeric' })}</b> {tr("with")} {parts.join(' and ')}.</p>
  }

  return (
    <div className="weekly">
      <div className="week-hero rv-hero">
        <div className="rv-top">
          <div className="rv-range"><Segmented options={RANGES} value={range} onChange={pick} /></div>
          <div className="mr-nav">
            <button type="button" aria-label={tr("Previous {unit}, {v1}", { unit, v1: near(-1) })} disabled={off <= first} onClick={() => setOff(o => o - 1)}>‹</button>
            <button type="button" aria-label={tr("Next {unit}, {v1}", { unit, v1: near(1) })} disabled={off >= 0} onClick={() => setOff(o => o + 1)}>›</button>
          </div>
        </div>
        <p className="rv-title" aria-live="polite"><b>{title}</b>{s.current && tr(" · so far")}</p>
        <h2 className="serif">{headline}</h2>
      </div>

      {s.empty ? (
        <div className="card">
          <Empty icon="moon" title={`Nothing logged ${s.current ? `this ${unit} yet` : `in ${title}`}`}
            text={s.current ? tr("Check in, tick a habit or take a few minutes to breathe, and your {unit} fills in here.", { unit }) : tr("Try another {unit} with the arrows above.", { unit })}
            action={s.current && go && <button type="button" className="primary" onClick={() => go('home')}>{tr("Check in on Today")}</button>} />
        </div>
      ) : <>
        <div className={`stats rv-stats${tiles.length === 3 ? ' three' : ''}`}>{tiles.map(id => {
          const [icon, value, label, cur, diff, fmt] = TILES[id](s, change)
          return <div key={id} className="card stat-tile">{icon}<b>{value}</b><span>{label}</span><Delta cur={cur} prev={diff == null ? null : cur - diff} label={prevLabel} fmt={fmt} /></div>
        })}</div>
        {compared && <p className="muted small rv-vs">{tr("Compared with {prevLabel}", { prevLabel })}</p>}

        {habits.length > 0 && <><h2 className="section">{tr("Habits")}</h2>
          <div className="card list-card">{habits.map(p => <HabitRow key={p.id} p={p} week={week} />)}</div></>}

        {hi && <div className="insights"><div className="card insight good">
          {hi.kind === 'run' ? <><span className="insight-emoji" aria-hidden="true">{hi.habit.icon}</span><p>{tr("Your longest run was")} <b>{tr("{hi_habit_bestRun} days", { hi_habit_bestRun: hi.habit.bestRun })}</b> {tr("of {hi_habit_name}.", { hi_habit_name: hi.habit.name })}</p></>
            : <><span className="insight-emoji" aria-hidden="true">⭐</span>{dayText(hi.key)}</>}
        </div></div>}

        {week && <CoachTake summary={summary} />}
        {week && off >= -1 && <OneThing rate={s.habitRate} />}

        <button type="button" className="ghost share-btn" onClick={() => shareText(summary)}><Icon name="upload" size={18} /> {tr("Share my {unit}", { unit })}{!isNative && tr(" (copies text)")}</button>
      </>}
      {!week && <Awards />}
    </div>
  )
}
