import Icon from './Icon.jsx'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { Empty, Sheet } from './ui.jsx'
import { dayKey, uid } from './store.js'
import { entriesFor, lineFor, undoEntry } from './autoLog.js'
import { tr } from './i18n.js'

// Automatic changes (auto-roll, missed-task reslot, auto-plan, focus detection, auto-tune) report here instead of
// Today shows one line (no toast), and "Done for you" lists them with Undo.

const ICON = { roll: 'calendar', reslot: 'calendar', plan: 'calendar', focus: 'target', tune: 'gear' }
const Ctx = createContext(null)

/** { record({ kind, text, prev }), open() } */
export const useAutoLog = () => useContext(Ctx)

export function AutoChangesProvider({ children }) {
  const d = useData()
  const [show, setShow] = useState(false)
  const data = useRef(d)
  useEffect(() => { data.current = d })
  const undo = useCallback((day, id) => {
    const d = data.current, e = entriesFor(d.autoLog, day).find(x => x.id === id)
    if (!e || e.undone) return
    undoEntry(e, d)
    d.markAutoUndone(day, id)
  }, [])
  const record = useCallback(entry => {
    data.current.addAutoLog({ id: uid(), day: dayKey(), ...entry })
  }, [])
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
        ? <Empty icon="lotus" title={tr("Nothing yet today")} text={tr("When the app moves, plans or logs something for you, it shows up here with Undo.")} />
        : <div className="card list-card">
          {list.map(e => (
            <div key={e.id} className={`row-item auto-row ${e.undone ? 'undone' : ''}`}>
              <span className="row-icon" aria-hidden="true"><Icon name={ICON[e.kind]} size={18} /></span>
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
