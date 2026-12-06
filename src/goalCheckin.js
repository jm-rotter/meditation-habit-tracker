// A kind check-in for a goal broken today (limit or before-time kinds). Pure.
// checkin(goal, status, todayKey) -> null | { text, canBlock, app }; dismissals live on goal.dismissedOn (a day key).
import { fmtMin, fmtTime } from './goalParse.js'

const END = 'Tomorrow is a fresh start.'

export function checkin(goal, status, todayKey) {
  const r = goal?.rule
  if (!r || !status || status.status !== 'broken' || goal.paused || goal.dismissedOn === todayKey) return null
  let text
  if (r.kind === 'appLimit') text = status.over > 0 && r.minutes > 0 ? `Over by ${fmtMin(status.over)} today. ${END}` : `Opened today. ${END}`
  else if (r.kind === 'appWindow' && r.before) text = `${status.name || 'Phone'} before ${fmtTime(r.before)} today. ${END}`
  else return null
  const app = status.app || null
  return { text, canBlock: !!app, app }
}
