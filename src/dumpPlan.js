// "Plan my day in words", placement (pure, no React): parsed items (dayPlanParse.js) + what's already on the
// day (timed tasks, focus and meditation sessions via agendaFor) -> timed blocks that never overlap, and the
// task patches that apply them. Exact times are kept (and flagged if they clash); everything else goes, in typed
// order, into the first free quarter hour of its part of the day. The on-device model may only re-time blocks.
import { agendaFor, hmOf, schedulePatch, taskMinutes, unscheduled } from './agenda.js'
import { dateOf, todayOrder } from './taskDates.js'

const MIN = 60000, Q = 15 * MIN
const HM = /^([01]\d|2[0-3]):[0-5]\d$/
const toMin = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const pad = n => String(n).padStart(2, '0')
// part of the day -> [from, to] in hours
export const PARTS = { first: [6, 9], morning: [8, 12], lunch: [12, 13.5], afternoon: [13, 17], evening: [17, 21], bed: [21, 23] }
const LENS = [
  [/^(?:call|phone|ring|text|email|e-mail|message|reply|pay|book|order|send|check)\b/i, 15],
  [/\b(?:gym|workout|work out|run|running|swim|yoga|class|training|exercise|hike|football|tennis)\b/i, 60],
  [/\b(?:groceries|grocery|shopping|shop|errands?|lunch|dinner|cook|cooking)\b/i, 45],
]

/** minutes for an item: its own length, else the matched task's estimate, else a guess from the words (30) */
export function defaultDur(item, tasks = [], focusLen = 25) {
  if (item.dur > 0) return item.dur
  const t = item.taskId && tasks.find(x => x.id === item.taskId)
  if (t) return taskMinutes(t, focusLen)
  return LENS.find(([re]) => re.test(item.title || ''))?.[1] ?? 30
}

/**
 * placeDay(items, { tasks, focus, sessions, day, now, focusLen, startHour = 7, endHour = 22 })
 *   -> { blocks: [{ key, title, at, start, end, dur, fixed, taskId?, clash?, item }] sorted by start,
 *        later: items dated another day, unplaced: items with no room left }
 * Fixed items (with `at`) go first. Others start no earlier than now (or startHour), on :00/:15/:30/:45,
 * after the thing typed before them, inside their part of the day when it has room (else after it).
 */
export function placeDay(items = [], { tasks = [], focus = [], sessions = [], day, now = new Date(), focusLen = 25, startHour = 7, endHour = 22 } = {}) {
  const ds = dateOf(day).getTime(), at = h => ds + h * 60 * MIN
  const up = ms => ds + Math.ceil((ms - ds) / Q) * Q
  const floor = up(Math.max(at(startHour), +now))
  const mine = new Set(items.map(i => i.taskId).filter(Boolean))
  const busy = agendaFor({ tasks: tasks.filter(t => !mine.has(t.id)), focus, sessions, today: day, focusLen, now: +now })
    .map(i => ({ start: i.start, end: i.end, title: i.title }))
  const later = items.filter(i => i.due && i.due !== day), today = items.filter(i => !(i.due && i.due !== day))
  const blocks = new Map(), unplaced = []
  const hit = (s, e) => [...busy, ...blocks.values()].filter(b => s < b.end && b.start < e)
  const block = (i, s, dur, fixed, clash) => blocks.set(i.key, { key: i.key, title: i.title, at: hmOf(s), start: s, end: s + dur * MIN, dur, fixed, ...(i.taskId ? { taskId: i.taskId } : {}), ...(clash ? { clash } : {}), item: i })
  // first free start >= s that starts before startMax and ends by endMax
  const fit = (s, d, startMax, endMax) => {
    for (s = up(s); s < startMax && s + d <= endMax;) {
      const h = hit(s, s + d)
      if (!h.length) return s
      s = up(Math.max(...h.map(b => b.end)))
    }
    return null
  }
  for (const i of today) if (i.at) {
    const s = ds + toMin(i.at) * MIN, dur = defaultDur(i, tasks, focusLen)
    block(i, s, dur, true, hit(s, s + dur * MIN)[0]?.title)
  }
  let cursor = floor
  for (const i of today) {
    if (i.at) { cursor = Math.max(cursor, blocks.get(i.key).end); continue }
    const dur = defaultDur(i, tasks, focusLen), d = dur * MIN
    const w = PARTS[i.part], cutoff = at(Math.max(endHour, w ? w[1] : 0))
    let s = null
    if (w) {
      const s0 = Math.max(floor, at(w[0]))
      s = fit(s0, d, at(w[1]), at(w[1])) ?? fit(s0, d, at(w[1]), cutoff) ?? fit(s0, d, cutoff, cutoff)
    } else s = fit(cursor, d, cutoff, cutoff) ?? fit(floor, d, cutoff, cutoff)
    if (s == null) { unplaced.push(i); continue }
    block(i, s, dur, false)
    cursor = s + d
  }
  return { blocks: [...blocks.values()].sort((a, b) => a.start - b.start), later, unplaced }
}

const newTask = (i, x) => ({ title: i.title, tags: i.tags || [], urgent: !!i.urgent, important: !!i.important, repeat: i.repeat || null, ...x })

/** { add: [task], update: [{ id, patch }] } that make the plan real; existing tasks keep their date rules (schedulePatch) */
export function planPatches({ blocks = [], later = [], unplaced = [] }, tasks = [], day) {
  const add = [], update = []
  const byId = id => tasks.find(t => t.id === id)
  for (const b of blocks) {
    const t = b.taskId && byId(b.taskId)
    if (t) update.push({ id: t.id, patch: { ...schedulePatch(t, b.at, day), ...(b.item.dur ? { mins: b.item.dur, est: null } : {}) } })
    else add.push(newTask(b.item, { due: day, time: b.at, mins: b.dur }))
  }
  for (const i of later) {
    if (i.taskId) { if (byId(i.taskId)) update.push({ id: i.taskId, patch: { due: i.due, ...(i.at ? { time: i.at } : {}) } }) }
    else add.push(newTask(i, { due: i.due, time: i.at || null, mins: i.dur || null }))
  }
  for (const i of unplaced) if (!i.taskId) add.push(newTask(i, { due: day, time: null, mins: i.dur || null }))
  return { add, update }
}

/** "Schedule all": every open task for `day` that has no time yet, as plan items in Today order */
export const scheduleAllItems = (tasks = [], day) =>
  unscheduled(tasks, day).sort(todayOrder(day)).map(t => ({ key: 't' + t.id, title: t.title, taskId: t.id, at: null, dur: null, part: null, due: null }))

/** move one block by `delta` minutes; it now has a fixed time and the rest flow around it on the next placeDay */
export function nudgeItems(items, blocks, key, delta) {
  const b = blocks.find(x => x.key === key)
  if (!b) return items
  const m = Math.min(23 * 60 + 45, Math.max(0, toMin(b.at) + delta))
  return items.map(i => (i.key === key ? { ...i, at: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` } : i))
}

/** prompt for the on-device model: it may only move the listed blocks (never add, drop or rename) */
export function tidyPrompt(blocks) {
  const lines = blocks.map(b => `${b.key} ${b.at} ${b.title} (${b.dur} min)`).join('\n')
  return {
    system: 'You arrange a day plan. Reply with JSON only.',
    prompt: `Here is my plan for today, one block per line: key, start time, title, length.\nReorder or re-time the blocks so the day flows well: demanding work earlier, errands together, calm things in the evening. Keep every block and its length, do not add or remove any, and do not let blocks overlap.\nReply with a JSON array like [{"key":"p0","at":"09:00"}], nothing else.\n\n${lines}`,
    temperature: 0.2, maxChars: 800,
  }
}

/** { key: 'HH:MM' } new start times from the model for known blocks, or null if the reply is unusable or overlaps */
export function mergeTidy(blocks, text) {
  let list
  try { const s = String(text ?? ''); list = JSON.parse(s.slice(s.indexOf('['), s.lastIndexOf(']') + 1)) } catch { return null }
  if (!Array.isArray(list)) return null
  const keys = new Set(blocks.map(b => b.key)), out = {}
  for (const e of list) if (e && keys.has(e.key) && HM.test(e.at || '')) out[e.key] = e.at
  if (!Object.keys(out).length) return null
  const span = blocks.map(b => { const s = out[b.key] ? toMin(out[b.key]) : toMin(b.at); return [s, s + b.dur] })
  const clash = span.some(([a, b], i) => span.some(([c, d], j) => i < j && a < d && c < b))
  return clash ? null : out
}
