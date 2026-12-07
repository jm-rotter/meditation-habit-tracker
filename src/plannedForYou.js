// The day plans itself (pure, no React): on the first open after the day starts (wake time, see
// planLoad dayStartFor), today's untimed tasks are placed into free time with autoPlan. Home applies
// the patches with an Undo toast and marks the day in settings.dayPlan = { day }.
import { keyOf } from './taskDates.js'
import { agendaFor, unscheduled } from './agenda.js'
import { autoPlan, applyPatches } from './autoPlan.js'
import { peakWindow } from './focusPeak.js'
import { DAY_END_HOUR, dayStartFor } from './planLoad.js'

const minOf = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }

/**
 * plannedForYou(data, now) -> { day, placed: [{ id, time, start, end }], patches: [{ id, patch }] } | null
 * data: { tasks, focus, sessions, events (calendar.js toAgendaItems), settings, sleep, phoneDays }.
 * null when it isn't time: before the day starts, already planned today, or the day is shut down.
 */
export function plannedForYou(data = {}, now = Date.now()) {
  const { tasks = [], focus = [], sessions = [], events = [], settings = {}, sleep = {}, phoneDays = {} } = data
  const day = keyOf(new Date(now))
  const dayStart = dayStartFor({ sleep, now })
  if (dayStart > minOf(now) || settings.dayPlan?.day === day || settings.taskShutdown === day) return null
  const focusLen = settings.focusLen || 25
  const todo = unscheduled(tasks, day)
  const items = agendaFor({ tasks, focus, sessions, events, today: day, focusLen, now })
  const { placed } = autoPlan({ tasks: todo, items, today: day, now, focusLen, endHour: DAY_END_HOUR, dayStart, peak: peakWindow(focus, phoneDays, day) })
  return { day, placed, patches: applyPatches(todo, placed, day) }
}
