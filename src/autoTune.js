import { applyChange } from './adapt.js'

// Auto-tune's pure steps (adapt.js proposes, AutoTune in Tuned.jsx applies and toasts).

/** the proposal to apply now: the first one, unless an automatic change already happened today */
export function pickAutoTune(list, log = [], now = Date.now()) {
  const today = new Date(now).toDateString()
  if (!list.length || log.some(e => e.auto && new Date(e.ts).toDateString() === today)) return null
  return list[0]
}

/** the toast's Undo: put back what the proposal changed and mark its log entry undone */
export function revertTune(d, p, ts) {
  applyChange(d, p.undo)
  d.adaptMarkUndone(ts)
}
