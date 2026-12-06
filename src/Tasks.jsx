import { useEffect, useMemo, useRef, useState } from 'react'
import { useData, quadrantOf, QUADRANTS } from './data.jsx'
import { Empty, Sheet } from './ui.jsx'
import { bucketOf, completedBetween, dateOf, daysAgoTs, dayFor, fmtTime, keyOf, planSuggestions, plusDays, priorityOrder, todayOrder } from './taskDates.js'
import { TaskItem } from './TaskItem.jsx'
import { useFocusOn, useRoundsByTask, useTaskAct } from './taskHooks.js'
import { QuickAddInput } from './QuickAdd.jsx'
import QuickAdd from './QuickAdd.jsx'
import TaskEditor from './TaskEditor.jsx'
import Icon from './Icon.jsx'
import { chromeFlags } from './taskChrome.js'
import { logbook, logbookSize, logDay, searchTasks } from './taskSearch.js'
import { buildTask } from './taskParse.js'
import { planLoad } from './planLoad.js'
import { fmtSpan } from './timelog.js'
import WeekStrip from './WeekStrip.jsx'
import { spreadWeek, weekLoad } from './weekPlan.js'
import { movePatch } from './moveDay.js'
import { useUX } from './ux.jsx'

const VIEWS = ['Today', 'Upcoming', 'Anytime', 'Matrix']
const VIEW_KEY = 'ch.taskview'
const DONE_PAGE = 25
const SR_ONLY = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }
const span = min => fmtSpan(min * 60000).replace(' ', '\u00a0') // '2h 05m' never splits across lines
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
/** today's planned focus load, live (recomputed when tasks, focus or the round length change) */
function usePlanLoad(tasks, today) {
  const { focus, settings } = useData()
  // re-check once a minute so 'fits before 10 pm' doesn't go stale while the view stays open
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000))
  useEffect(() => { const id = setInterval(() => setMinute(Math.floor(Date.now() / 60000)), 60000); return () => clearInterval(id) }, [])
  return useMemo(() => planLoad({ tasks, focus, today, focusLen: settings.focusLen, now: minute * 60000 }), [tasks, focus, today, settings.focusLen, minute])
}
/** query made only of #tags ('#work', '#work #home') -> ['work', ...], else null */
const tagsOnly = q => (q && q.split(/\s+/).every(w => /^#[\p{L}\p{N}_-]+$/u.test(w)) ? buildTask(q).tags : null)

/** one calm line for the Plan sheet: what's on today, and whether it fits before 10 pm */
function LoadSummary({ load }) {
  const free = Math.floor(load.availMin / 5) * 5
  const room = free ? `about ${span(free)} free before 10 pm` : 'it’s past 10 pm'
  const what = !load.tasks ? 'Nothing on today yet'
    : load.leftRounds ? `${plural(load.tasks, 'task')} · ~${span(load.leftMin)} of focus (${plural(load.leftRounds, 'round')})`
      : `${plural(load.tasks, 'task')} · planned rounds done`
  return (
    <div className="plan-load" aria-live="polite">
      <p className="muted small">{what} · {room}</p>
      {load.over && <p className="plan-load-nudge small"><Icon name="clock" size={14} /> More than fits before 10 pm: consider moving one to tomorrow</p>}
    </div>
  )
}

/** a past completion of a repeating task: read-only, the live task shows elsewhere */
function PastRow({ t, ts }) {
  const hm = new Date(ts).toTimeString().slice(0, 5)
  return (
    <div className="trow-wrap" role="group" aria-label={`${t.title}, done at ${fmtTime(hm)}`}>
      <div className="trow done past">
        <span className="tcheck on" aria-hidden="true"><Icon name="check" size={14} stroke={3.2} /></span>
        <span className="trow-body"><span className="trow-title">{t.title}</span>
          <span className="trow-meta"><span className="tm"><Icon name="repeat" size={12} />{fmtTime(hm)}</span></span></span>
      </div>
    </div>
  )
}

/** pick tasks for today: what's planned, then suggestions, then everything else */
function PlanSheet({ tasks, today, onClose }) {
  const { planTasks } = useData()
  const [all, setAll] = useState(false)
  const load = usePlanLoad(tasks, today)
  const planned = tasks.filter(t => !t.done && t.today && t.today <= today)
  const sugg = planSuggestions(tasks, today)
  const top = sugg.slice(0, 6), rest = tasks.filter(t => !t.done && !planned.includes(t) && !top.includes(t)).sort(priorityOrder)
  const Row = ({ t, on }) => (
    <button className={`plan-row ${on ? 'on' : ''}`} onClick={() => planTasks([t.id], on ? null : today)} aria-pressed={on}>
      <span className={`plan-tog q-${quadrantOf(t)}`}><Icon name={on ? 'check' : 'plus'} size={14} stroke={2.8} /></span>
      <span className="grow">{t.title}{t.due && <span className={`muted small block ${t.due < today ? 'late' : ''}`}>{t.due < today ? 'Overdue' : t.due === today ? 'Due today' : `Due ${dateOf(t.due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</span>}</span>
    </button>
  )
  return (
    <Sheet title="Plan today" onClose={onClose}>
      <p className="muted small">Pick what you’ll actually do today. Three good things beat ten maybes.</p>
      <LoadSummary load={load} />
      {planned.length > 0 && <><h3 className="label">Planned · {planned.length}</h3><div className="card list-card">{planned.map(t => <Row key={t.id} t={t} on />)}</div></>}
      {top.length > 0 && <><h3 className="label">Suggested</h3><div className="card list-card">{top.map(t => <Row key={t.id} t={t} />)}</div></>}
      {rest.length > 0 && <>
        <h3 className="label">Everything else · {rest.length}</h3>
        <div className="card list-card">{(all ? rest : rest.slice(0, 12)).map(t => <Row key={t.id} t={t} />)}</div>
        {!all && rest.length > 12 && <button className="link" onClick={() => setAll(true)}>Show all {rest.length}</button>}
      </>}
      {!planned.length && !top.length && !rest.length && <Empty emoji="🌤️" title="Nothing to plan" text="Add a few tasks first." />}
      <div className="btn-row"><button className="primary grow" onClick={onClose}>Done</button></div>
    </Sheet>
  )
}

/** preview of "Spread my week": the moves, then one Apply with Undo */
function SpreadSheet({ moves, tasks, today, onClose }) {
  const { updateTask, restoreTasks } = useData()
  const { toast } = useUX()
  const byId = new Map(tasks.map(t => [t.id, t]))
  const dn = k => dateOf(k).toLocaleDateString(undefined, { weekday: 'short' })
  const apply = () => {
    const snaps = moves.map(m => byId.get(m.id))
    for (const m of moves) updateTask(m.id, movePatch(byId.get(m.id), m.to, today))
    toast(`Spread ${plural(moves.length, 'task')} across your week`, { icon: '🗓️', action: { label: 'Undo', onClick: () => restoreTasks(snaps) } })
    onClose()
  }
  return (
    <Sheet title="Spread my week" onClose={onClose}>
      {moves.length === 0 ? <p className="muted">Your week looks balanced.</p> : <>
        <p className="muted small">Moves tasks without a time off days with more than 4 h planned.</p>
        <ul className="wk-moves">{moves.map(m => <li key={m.id}><span>{byId.get(m.id).title}</span><span>{dn(m.from)} to {dn(m.to)}</span></li>)}</ul>
      </>}
      <div className="btn-row">
        {moves.length > 0 && <button type="button" className="primary grow" onClick={apply}>Move {plural(moves.length, 'task')}</button>}
        <button type="button" className="ghost grow" onClick={onClose}>{moves.length ? 'Cancel' : 'Close'}</button>
      </div>
    </Sheet>
  )
}

export default function Tasks({ startFocus }) {
  const { tasks, updateTask, settings } = useData()
  const act = useTaskAct()
  const focusOn = useFocusOn(startFocus)
  const rounds = useRoundsByTask()
  const [view, setViewRaw] = useState(() => { const v = localStorage.getItem(VIEW_KEY); return VIEWS.includes(v) ? v : 'Today' })
  const setView = v => { setViewRaw(v); try { localStorage.setItem(VIEW_KEY, v) } catch { /* ignore */ } }
  const [tag, setTag] = useState(null)
  const [edit, setEdit] = useState(null)       // task being edited, or { preset } for a new one
  const [adding, setAdding] = useState(null)   // QuickAdd sheet defaults
  const [plan, setPlan] = useState(false)
  const [selDay, setSelDay] = useState(null)   // Upcoming: day filter from the week strip
  const [spread, setSpread] = useState(false)
  const [doneN, setDoneN] = useState(0)        // completed shown (0 = collapsed)
  const [over, setOver] = useState(null)
  const [query, setQuery] = useState(null)     // null = search closed
  const [addText, setAddText] = useState('')   // QuickAdd prefill (from "no results")
  const searchBtn = useRef(null)
  const today = keyOf()
  const q = query?.trim() || ''
  const results = useMemo(() => searchTasks(tasks, q), [tasks, q])
  const qTags = useMemo(() => tagsOnly(q), [q])
  const chrome = useMemo(() => chromeFlags(tasks), [tasks])
  const openSearch = () => { setTag(null); setQuery('') }
  const closeSearch = () => { setQuery(null); setTag(null); setTimeout(() => searchBtn.current?.focus(), 0) }

  const d = useMemo(() => {
    const tags = [...new Set(tasks.flatMap(t => t.tags || []))].sort()
    const pick = tag ? tasks.filter(t => t.tags?.includes(tag)) : tasks
    const b = { today: [], upcoming: [], anytime: [] }, done = []
    for (const t of pick) (t.done ? done : b[bucketOf(t, today)]).push(t)
    b.today.sort(todayOrder(today))
    b.anytime.sort(priorityOrder)
    // upcoming: one group per day for the next 14 days, then "Later"
    const horizon = plusDays(today, 14), groups = new Map(), later = []
    for (const t of b.upcoming.sort((x, y) => dayFor(x).localeCompare(dayFor(y)) || (x.time || '99').localeCompare(y.time || '99') || priorityOrder(x, y))) {
      const k = dayFor(t)
      if (k > horizon) later.push(t)
      else { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t) }
    }
    const doneToday = done.filter(t => t.doneAt && keyOf(new Date(t.doneAt)) === today)
    return { tags, b, groups: [...groups], later, pick, logN: logbookSize(pick), doneToday, open: pick.filter(t => !t.done) }
  }, [tasks, tag, today])
  const tagRow = (
    <div className="chips tag-filter" role="group" aria-label="Filter by tag" style={{ flex: 1, minWidth: 0, margin: 0, paddingBottom: '.2rem' }}>
      {d.tags.map(x => <button key={x} className={`chip small-chip ${tag === x ? 'on' : ''}`} aria-pressed={tag === x} onClick={() => setTag(tag === x ? null : x)}>#{x}</button>)}
    </div>
  )
  const load = usePlanLoad(d.pick, today) // follows the tag filter, like the counts beside it
  const log = useMemo(() => (doneN ? logbook(d.pick, today, doneN) : []), [d.pick, today, doneN])
  const week = useMemo(() => weekLoad(d.pick, today, settings.focusLen), [d.pick, today, settings.focusLen])
  const moves = useMemo(() => spreadWeek(d.pick, today, { focusLen: settings.focusLen }), [d.pick, today, settings.focusLen])
  const doneWeek = useMemo(() => completedBetween(tasks, daysAgoTs(7)), [tasks])
  const counts = { Today: d.b.today.length, Upcoming: d.b.upcoming.length, Anytime: d.b.anytime.length, Matrix: d.open.length }

  const row = (t, extra = {}) => <TaskItem key={t.id} t={t} today={today} rounds={rounds[t.id] || 0} act={act} onOpen={setEdit} {...extra} />
  const drop = (e, q) => {
    e.preventDefault(); setOver(null)
    const id = e.dataTransfer.getData('text/plain')
    if (id) updateTask(id, { urgent: QUADRANTS[q].urgent, important: QUADRANTS[q].important })
  }
  const defaults = useMemo(() => (view === 'Today' ? { today } : {}), [view, today])

  return (
    <div className="tasks">
      <QuickAddInput defaults={defaults} placeholder={view === 'Today' ? 'Add to today…  try “call Sam 5pm”' : 'Add a task…  try “report fri !”'} />

      {tasks.length === 0 && <>
        <Empty emoji="📝" title="No tasks yet" text="Capture the first thing on your mind." />
        <div className="btn-row"><button className="primary grow" onClick={() => { setAddText(''); setAdding({ today }) }}>Add task</button></div>
      </>}

      {tasks.length > 0 && <div className="tviews" role="tablist" aria-label="Task views">
        {VIEWS.map(v => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {v}{v !== 'Matrix' && counts[v] > 0 && <span className={`cnt ${v === 'Today' && d.b.today.some(t => t.due && t.due < today) ? 'late' : ''}`}>{counts[v]}</span>}
          </button>
        ))}
      </div>}

      {tasks.length > 0 && (chrome.showTags || chrome.showSearch) && (
        <div className="tv-head tsearch-row" role={query === null ? undefined : 'search'}>
          {query === null ? (
            <>
              {chrome.showTags && d.tags.length > 0 ? tagRow : <span />}
              {chrome.showSearch && <button ref={searchBtn} className="icon-btn sm" onClick={openSearch} aria-label="Search tasks"><Icon name="search" size={17} /></button>}
            </>
          ) : (
            <>
              <input className="search" style={{ margin: 0, flex: 1, minWidth: 0 }} type="search" value={query} autoFocus autoComplete="off" enterKeyHint="search"
                onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); closeSearch() } }}
                placeholder="Search titles, notes, #tags…" aria-label="Search tasks" maxLength={200} />
              <button className="icon-btn sm" onClick={closeSearch} aria-label="Close search"><Icon name="x" size={17} /></button>
            </>
          )}
        </div>
      )}
      {query !== null && chrome.showTags && d.tags.length > 0 && <div className="tv-head tsearch-row">{tagRow}</div>}

      {q && <>
        <p className="muted small tv-sub" aria-live="polite" style={results.length ? undefined : SR_ONLY}>{results.length ? `${results.length} ${results.length === 1 ? 'task' : 'tasks'}` : 'No matches'}</p>
        {results.length === 0 && <>
          <Empty emoji="🔍" title="Nothing found" text="Try fewer words, or capture it now." />
          <div className="btn-row">{qTags
            ? <button className="primary grow" onClick={() => { setAddText(''); setAdding({ tags: qTags }) }}>Add a task tagged {qTags.map(x => '#' + x).join(' ')}</button>
            : <button className="primary grow" onClick={() => { setAddText(q); setAdding({}) }}>Add “{q.length > 30 ? q.slice(0, 29) + '…' : q}” as a task</button>}</div>
        </>}
        <div className="tlist">{results.map(t => row(t, t.done ? { snooze: false } : {}))}</div>
      </>}

      {!q && tasks.length > 0 && <>

      {view === 'Today' && <>
        <div className="tv-head">
          <span className="muted small">{d.b.today.length ? `${d.b.today.length} to do` : 'Nothing left'}{d.doneToday.length ? ` · ${d.doneToday.length} done today` : ''} · {doneWeek} this week{load.leftRounds > 0 ? ` · ~${span(load.leftMin)} planned` : ''}</span>
          <button className="ghost small-btn" onClick={() => setPlan(true)}><Icon name="sun" size={15} /> Plan</button>
        </div>
        {d.b.today.length === 0 && <Empty emoji={d.doneToday.length ? '🎉' : '🌤️'} title={d.doneToday.length ? 'Today is done' : 'A clear day'} text={d.doneToday.length ? 'Everything planned is finished. Rest, or pull something forward.' : 'Plan a few tasks for today, or add one above.'} />}
        <div className="tlist">{d.b.today.map(t => row(t, { hideDay: today, onFocus: focusOn }))}</div>
        {d.doneToday.length > 0 && <div className="tlist done-today">{d.doneToday.map(t => row(t, { hideDay: today }))}</div>}
      </>}

      {view === 'Upcoming' && <>
        <WeekStrip week={week} sel={selDay} onSel={setSelDay} today={today} />
        {selDay && <div className="tv-head"><b>{selDay === today ? 'Today' : selDay === plusDays(today, 1) ? 'Tomorrow' : dateOf(selDay).toLocaleDateString(undefined, { weekday: 'long' })}</b><button type="button" className="link" onClick={() => setSelDay(null)}>Show all</button></div>}
        {!selDay && d.b.upcoming.length > 1 && <div className="wk-spread"><span className="muted small">{moves.length ? 'A day is over 4 h' : week.some(w => w.mins > 240) ? 'Nothing flexible to move' : 'Your week looks balanced'}</span><button type="button" className="ghost small-btn" onClick={() => setSpread(true)}>Spread my week</button></div>}
        {!selDay && d.b.upcoming.length === 0 && <>
          <Empty emoji="🗓️" title="Nothing scheduled" text="Type a date when you add a task: “fri”, “dec 24”, “in 3 days”." />
          <div className="btn-row"><button type="button" className="primary grow" onClick={() => { setAddText(''); setAdding({ due: plusDays(today, 1) }) }}>Add task</button></div>
        </>}
        {selDay === today && <div className="tlist">{d.b.today.map(t => row(t, { hideDay: today }))}</div>}
        {selDay && selDay !== today && !d.groups.some(([k]) => k === selDay) && <>
          <Empty emoji="🌤️" title="A clear day" text="Nothing planned yet." />
          <div className="btn-row"><button type="button" className="primary grow" onClick={() => setAdding({ due: selDay })}>Add task</button></div>
        </>}
        {selDay !== today && d.groups.filter(([k]) => !selDay || k === selDay).map(([k, items]) => (
          <div key={k} className="tgroup">
            <div className="tgroup-head"><b>{k === plusDays(today, 1) ? 'Tomorrow' : dateOf(k).toLocaleDateString(undefined, { weekday: 'long' })}</b><span>{dateOf(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
              <button className="mini-add" onClick={() => setAdding({ due: k })} aria-label={`Add task on ${k}`}><Icon name="plus" size={14} stroke={2.4} /></button></div>
            <div className="tlist">{items.map(t => row(t, { hideDay: k, snooze: false }))}</div>
          </div>
        ))}
        {!selDay && d.later.length > 0 && <div className="tgroup"><div className="tgroup-head"><b>Later</b><span>{d.later.length}</span></div><div className="tlist">{d.later.map(t => row(t, { snooze: false }))}</div></div>}
      </>}

      {view === 'Anytime' && <>
        <p className="muted small tv-sub">No date yet. Swipe left to do it tomorrow, or plan it for today.</p>
        {d.b.anytime.length === 0 && <Empty emoji="📥" title="All sorted" text="Tasks without a date land here." />}
        <div className="tlist">{d.b.anytime.map(t => row(t))}</div>
      </>}

      {view === 'Matrix' && <>
        <div className="axis"><span /><span>Urgent</span><span>Not urgent</span></div>
        <div className="matrix">
          <div className="axis-y"><span>Important</span></div>
          {['do', 'plan'].map(renderQuadrant)}
          <div className="axis-y"><span>Not important</span></div>
          {['delegate', 'drop'].map(renderQuadrant)}
        </div>
        <p className="muted small center">Tap a task to edit · drag between boxes on desktop</p>
      </>}

      {chrome.showLogbook && d.logN > 0 && (
        <div className="tgroup logbook">
          <button className="link" onClick={() => setDoneN(n => (n ? 0 : DONE_PAGE))} aria-expanded={doneN > 0}>{doneN ? 'Hide' : 'Show'} logbook ({d.logN} done)</button>
          {log.map(([k, es]) => (
            <div key={k} className="tgroup">
              <div className="tgroup-head"><b>{logDay(k, today)}</b><span>{es.length} done</span></div>
              <div className="tlist">{es.map(e => (e.past ? <PastRow key={`${e.t.id}-${e.ts}`} t={e.t} ts={e.ts} /> : row(e.t, { snooze: false })))}</div>
            </div>
          ))}
          {doneN > 0 && d.logN > doneN && <button className="link" onClick={() => setDoneN(n => n + DONE_PAGE * 2)}>Show more</button>}
        </div>
      )}
      </>}

      {edit && <TaskEditor task={edit.preset ? null : edit} preset={edit.preset} onClose={() => setEdit(null)} />}
      {adding && <QuickAdd defaults={adding} initialText={addText} onClose={() => { setAdding(null); setAddText('') }} />}
      {spread && <SpreadSheet moves={moves} tasks={d.pick} today={today} onClose={() => setSpread(false)} />}
      {plan && <PlanSheet tasks={tasks} today={today} onClose={() => setPlan(false)} />}
    </div>
  )

  function renderQuadrant(q) {
    const items = d.open.filter(t => quadrantOf(t) === q).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
    return (
      <div key={q} className={`quad q-${q} ${over === q ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(q) }} onDragLeave={() => setOver(null)} onDrop={e => drop(e, q)}>
        <div className="quad-head">
          <div><b>{QUADRANTS[q].title}</b><span className="count">{items.length}</span></div>
          <button className="mini-add" onClick={() => setAdding({ urgent: QUADRANTS[q].urgent, important: QUADRANTS[q].important })} aria-label={`Add to ${QUADRANTS[q].title}`}><Icon name="plus" size={16} stroke={2.4} /></button>
        </div>
        <div className="quad-list">
          {items.length === 0 && <span className="quad-empty">{q === 'do' ? 'Crises & deadlines' : q === 'plan' ? 'Goals & growth' : q === 'delegate' ? 'Interruptions' : 'Time-wasters'}</span>}
          {items.map(t => row(t, { compact: true, draggable: true }))}
        </div>
      </div>
    )
  }
}
