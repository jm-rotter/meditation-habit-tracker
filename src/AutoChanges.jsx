import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { Empty, Sheet } from './ui.jsx'
import { dayKey, uid } from './store.js'
import { batchText, entriesFor, lineFor, undoEntry } from './autoLog.js'
import { tr } from './i18n.js'

// Automatic changes (auto-roll, missed-task reslot, auto-plan, focus detection, auto-tune) report here instead of
// each toasting: changes within 3 s share one toast, Today shows one line, and "Done for you" lists them with Undo.

const ICON = { roll: '📅', reslot: '📅', plan: '🗓️', focus: '📵', tune: '🎛️' }
const BATCH_MS = 3000
const Ctx = createContext(null)

/** { record({ kind, text, prev }), open() } */
export const useAutoLog = () => useContext(Ctx)

export function AutoChangesProvider({ children }) {
  const d = useData()
  const { toast } = useUX()
  const [show, setShow] = useState(false)
  const data = useRef(d), batch = useRef({ until: 0, list: [] })
  useEffect(() => { data.current = d })
  const undo = useCallback((day, id) => {
    const d = data.current, e = entriesFor(d.autoLog, day).find(x => x.id === id)
    if (!e || e.undone) return
    undoEntry(e, d)
    d.markAutoUndone(day, id)
  }, [])
  const record = useCallback(entry => {
    const now = Date.now(), e = { id: uid(), day: dayKey(), ...entry }, b = batch.current
    data.current.addAutoLog(e)
    if (now > b.until) b.list = []
    b.list.push(e); b.until = now + BATCH_MS
    const one = b.list.length === 1
    toast(batchText(b.list), {
      id: 'auto-log', icon: one ? ICON[e.kind] : '✨', ms: 6000,
      action: one ? { label: 'Undo', onClick: () => undo(e.day, e.id) } : { label: 'Review', onClick: () => setShow(true) },
    })
  }, [toast, undo])
  const value = useMemo(() => ({ record, open: () => setShow(true) }), [record])
  return (
    <Ctx.Provider value={value}>
      {children}
      {show && <AutoSheet undo={undo} onClose={() => setShow(false)} />}
    </Ctx.Provider>
  )
}

function AutoSheet({ undo, onClose }) {
  const { autoLog } = useData(), day = dayKey()
  const list = [...entriesFor(autoLog, day)].reverse()
  return (
    <Sheet title={tr("Done for you")} onClose={onClose}>
      {!list.length
        ? <Empty emoji="🌿" title={tr("Nothing yet today")} text={tr("When the app moves, plans or logs something for you, it shows up here with Undo.")} />
        : <div className="card list-card">
          {list.map(e => (
            <div key={e.id} className={`row-item auto-row ${e.undone ? 'undone' : ''}`}>
              <span className="row-icon" aria-hidden="true">{ICON[e.kind]}</span>
              <span className="grow">{e.text}</span>
              <button type="button" className="ghost small-btn" disabled={e.undone} onClick={() => undo(day, e.id)} aria-label={e.undone ? tr("Undone: {e_text}", { e_text: e.text }) : tr("Undo: {e_text}", { e_text: e.text })}>{e.undone ? tr("Undone") : tr("Undo")}</button>
            </div>
          ))}
        </div>}
    </Sheet>
  )
}

/** Today's one line under the summary card, until the day ends; nothing when no change stands */
export function AutoLine({ day }) {
  const { autoLog, focus } = useData(), { open } = useAutoLog()
  const text = lineFor(entriesFor(autoLog, day), focus)
  if (!text) return null
  return (
    <button type="button" className="auto-line" onClick={open}>
      <span className="grow">{tr("Done for you: {text}", { text })}</span><span className="auto-review">{tr("Review")}</span>
    </button>
  )
}
