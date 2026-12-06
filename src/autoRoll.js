// Pure auto-reschedule (no React): leftovers roll off an overfull Today, missed timed tasks take the next
// free slot. App.jsx applies the patches and shows one toast with Undo.
import { dateOf, fmtTime, keyOf, plusDays } from './taskDates.js'
import { freeSlots, isBusy, taskMinutes, timedToday } from './agenda.js'
import { hasRoom, isFlexible, weekLoad } from './weekPlan.js'

const MIN = 60000, GRACE = 30, END_HOUR = 22
const at = (day, hm) => { const [h, m] = hm.split(':').map(Number); const d = dateOf(day); d.setHours(h, m, 0, 0); return d.getTime() }

/**
 * When today is over `capacityMin`, flexible leftovers (planned on an earlier day, no time, not urgent, no
 * deadline, not repeating) move to the next day with room, lowest priority (not important, newest) first.
 * -> [{ id, title, patch: { today, slipDays } }]; the missed day is kept in slipDays for the stuck card.
 */
export function rollMorning(tasks = [], today = keyOf(), { capacityMin = 240, focusLen = 25 } = {}) {
  const days = weekLoad(tasks, today, focusLen)
  const cands = tasks.filter(t => isFlexible(t) && !t.due && t.today < today)
    .sort((a, b) => !!a.important - !!b.important || (b.created || 0) - (a.created || 0))
  const out = []
  for (const t of cands) {
    if (days[0].mins <= capacityMin) break
    const m = taskMinutes(t, focusLen), to = days.slice(1).find(x => hasRoom(x, m, capacityMin))
    if (!to) continue
    days[0].mins -= m; to.mins += m
    out.push({ id: t.id, title: t.title, patch: { today: to.day, slipDays: t.slipDays?.includes(t.today) ? t.slipDays : [...(t.slipDays || []), t.today] } })
  }
  return out
}

/** 'Moved 2 tasks to Wed and Thu' / 'Pay rent moved to tomorrow' */
export function rollMessage(moves, today = keyOf()) {
  const days = [...new Set(moves.map(m => m.patch.today))].sort()
  const name = k => k === plusDays(today, 1) ? 'tomorrow' : dateOf(k).toLocaleDateString('en-US', { weekday: 'short' })
  if (moves.length === 1) return `${moves[0].title} moved to ${name(days[0])}`
  const names = days.map(name)
  return `Moved ${moves.length} tasks to ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}`
}

/**
 * Today's open timed tasks whose start passed more than 30 minutes ago move to the next free slot today,
 * or lose their time (time: null) when nothing is left before 22:00. `items` is agendaFor(); `skip` is
 * { [taskId]: dayKey } of tasks already moved today. -> [{ id, title, patch: { time } }]
 */
export function reslotMissed(tasks = [], items = [], now = Date.now(), { skip = {}, focusLen = 25 } = {}) {
  const today = keyOf(new Date(now)), busy = items.filter(isBusy), out = []
  const missed = tasks.filter(t => timedToday(t, today) && !t.repeat && skip[t.id] !== today && at(today, t.time) + GRACE * MIN < now)
    .sort((a, b) => a.time.localeCompare(b.time))
  for (const t of missed) {
    const dur = taskMinutes(t, focusLen)
    const others = busy.filter(i => i.id !== t.id)
    const [hm = null] = freeSlots(others, now, { durMin: dur, count: 1, endHour: END_HOUR })
    out.push({ id: t.id, title: t.title, patch: { time: hm } })
    busy.splice(0, busy.length, ...others)
    if (hm) busy.push({ kind: 'task', id: t.id, start: at(today, hm), end: at(today, hm) + dur * MIN })
  }
  return out
}

export const reslotMessage = m => m.patch.time ? `${m.title} moved to ${fmtTime(m.patch.time)}` : `${m.title} has no time left today`
