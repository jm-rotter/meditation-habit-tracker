import { prevOf } from './autoLog.js'

// Auto-tune's pure steps (adapt.js proposes, AutoTune in Tuned.jsx applies and records it in the auto log).

/** the proposal to apply now: the first one, unless an automatic change already happened today */
export function pickAutoTune(list, log = [], now = Date.now()) {
  const today = new Date(now).toDateString()
  if (!list.length || log.some(e => e.auto && new Date(e.ts).toDateString() === today)) return null
  return list[0]
}

/** Undo as data: the old values of what the proposal is about to change (autoLog prev) */
export function tunePrev(d, { apply }) {
  const out = []
  if (apply.settings) out.push(prevOf('settings', d.settings, apply.settings))
  const h = apply.habit && d.habits.find(x => x.id === apply.habit)
  if (h) out.push(prevOf('habits', h, apply.patch))
  return out
}
