import { PROGRAMS, sessionById } from './content.js'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { Sheet, grad } from './ui.jsx'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

export const programProgress = (programs, p) => {
  const done = programs[p.id]?.done || {}
  const n = Object.keys(done).length
  const next = p.days.findIndex((_, i) => !done[i])
  return { n, total: p.days.length, next, finished: next === -1, doneToday: Object.values(done).includes(dayKey()) }
}

export function ProgramCard({ p, onOpen, wide }) {
  const { programs } = useData()
  const pr = programProgress(programs, p)
  return (
    <button className={`program-card ${wide ? 'wide' : ''}`} style={{ background: grad(p.hue) }} onClick={() => onOpen(p)}>
      <span className="program-icon">{p.icon}</span>
      <span className="med-tag">{pr.finished ? tr("Completed") : pr.n ? tr("Day {v1} of {pr_total}", { v1: pr.next + 1, pr_total: pr.total }) : tr("{pr_total} days", { pr_total: pr.total })}</span>
      <span className="med-title">{p.title}</span>
      {!wide && <span className="med-blurb">{p.blurb}</span>}
      <span className="prog-bar"><i style={{ width: `${(pr.n / pr.total) * 100}%` }} /></span>
    </button>
  )
}

export function ProgramSheet({ program: p, onClose, onStart }) {
  const { programs, resetProgram } = useData()
  const { confirm } = useUX()
  const pr = programProgress(programs, p)
  const done = programs[p.id]?.done || {}
  return (
    <Sheet title={p.title} onClose={onClose} tall>
      <div className="sheet-hero" style={{ background: grad(p.hue) }}><p>{p.blurb}</p><p className="small" style={{ opacity: .85, marginTop: '.4rem' }}>{tr("{pr_n}/{pr_total} complete", { pr_n: pr.n, pr_total: pr.total })}{pr.doneToday && !pr.finished ? tr(" · today’s session done 🎉") : ''}</p></div>
      <div className="day-list">
        {p.days.map((day, i) => {
          const s = sessionById(day.session)
          const isNext = i === pr.next, locked = pr.next !== -1 && i > pr.next
          return (
            <button key={i} className={`day-item ${done[i] ? 'done' : ''} ${isNext ? 'next' : ''}`} disabled={locked} onClick={() => onStart(p, i)}>
              <span className="day-num">{done[i] ? <Icon name="check" size={16} stroke={3} /> : i + 1}</span>
              <div className="grow"><b>{s?.title}</b><div className="muted small">{tr("{day_note} · {day_minutes} min", { day_note: day.note, day_minutes: day.minutes })}</div></div>
              {locked ? <span className="muted">🔒</span> : <Icon name="play" size={16} fill stroke={0} />}
            </button>
          )
        })}
      </div>
      {pr.next !== -1 && <button className="primary big" onClick={() => onStart(p, pr.next)}><Icon name="play" size={18} fill stroke={0} /> {pr.n ? tr("Continue with day {v1}", { v1: pr.next + 1 }) : tr("Start day 1")}</button>}
      {pr.finished && <p className="center muted">{tr("You finished this program. Replay any day above.")}</p>}
      {pr.n > 0 && <button className="link center-block" onClick={async () => { if (await confirm({ title: 'Restart program?', body: 'Your progress in this program will be cleared.', ok: 'Restart', danger: true })) resetProgram(p.id) }}>{tr("Restart program")}</button>}
      <p className="muted small center">{tr("Tip: one day at a time works best. Come back tomorrow for the next step.")}</p>
    </Sheet>
  )
}

export { PROGRAMS }
