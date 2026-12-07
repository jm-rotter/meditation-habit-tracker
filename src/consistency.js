// Consistency across everything the app tracks. Pure: data + today -> rows.
// A row has `cells` for the last 180 days (oldest first): { k, h, d } = hits and due that day (d: 0 = not applicable),
// and `start`, the first day it was tracked.
import { addDays, dayKey, fmtMin, parseKey } from './store.js'
import { MOODS } from './content.js'
import { isPaused, isSkipped, scheduleOf, isScheduled, weekKeys } from './habitStats.js'
import { bedMinutes } from './sleepLog.js'

export const DAYS = 180
const H = 36e5
const FLAT = 3 // percentage points
const MIN_DAYS = 7 // fewer tracked days than this in a range: 'New', no percentage
const STEADY = 0.8 // a steady week: at least 80% of due habits done

const daysTo = today => Array.from({ length: DAYS }, (_, i) => dayKey(addDays(parseKey(today), i - (DAYS - 1))))
const cell = (k, h, d) => ({ k, h, d })
const dayOf = ts => dayKey(new Date(ts))
const plus = (k, n) => dayKey(addDays(parseKey(k), n))
const lead = (k, ws) => (parseKey(k).getDay() - ws + 7) % 7
const firstDay = (h, today) => [h.created || today, ...Object.keys(h.done || {})].sort()[0]

/** hit (1) / miss (0) / n.a. (null) per day -> cells. Days before `from` are n.a. */
const simple = (keys, from, fn) => keys.map(k => { const v = k < from ? null : fn(k); return v == null ? cell(k, 0, 0) : cell(k, v ? 1 : 0, 1) })

function habitCells(h, keys, today, done, ws) {
  const first = firstDay(h, today)
  const s = scheduleOf(h)
  if (s.type !== 'weekly') return keys.map(k => {
    const d = done(k)
    if (k < first || (isSkipped(h, k) && !d) || !isScheduled(h, k)) return cell(k, 0, 0)
    return cell(k, d ? 1 : 0, 1)
  })
  // weekly count: hits = ticks, due = the target; a shortfall is spread over the days that weren't ticked
  const out = new Map()
  for (const k of keys) {
    if (out.has(k)) continue
    const wk = weekKeys(k, ws), past = wk.filter(x => x <= today)
    const ticked = past.filter(done), free = past.filter(x => !done(x) && x >= first && !isPaused(h, x))
    const need = s.count - ticked.length
    const shortfall = Math.max(0, need - (7 - past.length))
    for (const x of wk) {
      if (done(x)) out.set(x, cell(x, 1, 1))
      else if (free.includes(x) && shortfall > 0) out.set(x, cell(x, 0, shortfall / free.length))
      else out.set(x, cell(x, 0, 0))
    }
  }
  return keys.map(k => out.get(k))
}

const row = (id, name, kind, cells, start) => cells.some(c => c.d > 0) ? { id, name, kind, cells, start } : null

export function consistencyRows({ today, habits = [], habitDone, sleep = {}, moods = {}, focusByDay = {}, tasks = [], phoneDays = {}, journal = [], settings = {}, weekStart = 1 }) {
  const keys = daysTo(today)
  const rows = []
  for (const h of habits) rows.push(row(h.id, h.name, 'habit', habitCells(h, keys, today, k => !!habitDone(h, k), weekStart), firstDay(h, today)))

  const firstOf = set => [...set].sort()[0] || '9999'
  const life = (id, name, from, fn) => rows.push(row(id, name, 'life', simple(keys, from, fn), from))
  const activity = (id, name, set) => life(id, name, firstOf(set), k => set.has(k))
  activity('mood', 'Mood logged', new Set(Object.keys(moods).filter(k => moods[k])))
  activity('focus', 'Focus session', new Set(Object.keys(focusByDay).filter(k => focusByDay[k] > 0)))
  const taskDays = new Set()
  for (const t of tasks) for (const ts of [t.doneAt, ...(t.completions || [])]) if (ts > 0) taskDays.add(dayOf(ts))
  activity('tasks', 'Tasks done', taskDays)
  activity('journal', 'Journal', new Set(journal.map(j => j.date).filter(Boolean)))

  const target = (settings.sleepTarget || 8) * H
  const nights = Object.entries(sleep).filter(([k, e]) => e?.ms > 0 && k <= today)
  const hours = new Map(nights.map(([k, e]) => [k, e.ms >= target]))
  life('sleep-hours', 'Sleep hours', firstOf(hours.keys()), k => hours.get(k) ?? null)
  const beds = nights.filter(([, e]) => e.bed > 0).map(([k, e]) => [k, bedMinutes(e.bed)])
  if (beds.length >= 4) {
    const usual = beds.reduce((s, [, m]) => s + m, 0) / beds.length
    const near = new Map(beds.map(([k, m]) => [k, Math.abs(m - usual) <= 45]))
    life('sleep-bed', 'Regular bedtime', firstOf(near.keys()), k => near.get(k) ?? null)
  }

  if (settings.screenGoal > 0) {
    const ok = new Map(Object.entries(phoneDays).filter(([, d]) => d?.available && !d.partial).map(([k, d]) => [k, d.totalMs <= settings.screenGoal * 6e4]))
    life('phone', 'Phone under limit', firstOf(ok.keys()), k => ok.get(k) ?? null)
  }
  return rows.filter(Boolean)
}

const share = cells => { const d = cells.reduce((a, c) => a + c.d, 0); return d > 0 ? cells.reduce((a, c) => a + c.h, 0) / d : null }

/** share of a window, null when it has fewer than MIN_DAYS tracked days (on or after the row's start) */
const windowShare = (r, cells) => cells.filter(c => c.k >= r.start).length < MIN_DAYS ? null : share(cells)

/** pct (0-100) over the last `range` days, vs the `range` days before: trend 'up' | 'down' | 'flat' | null.
 *  fresh: too few tracked days in the range to judge yet ('New') */
export function summarize(r, range) {
  const n = r.cells.length, now = r.cells.slice(n - range)
  const cur = windowShare(r, now), prev = windowShare(r, r.cells.slice(Math.max(0, n - 2 * range), n - range))
  const pct = cur == null ? null : cur * 100
  const diff = pct != null && prev != null ? pct - prev * 100 : null
  return { pct, prev: prev == null ? null : prev * 100, fresh: now.filter(c => c.k >= r.start).length < MIN_DAYS, trend: diff == null ? null : Math.abs(diff) < FLAT ? 'flat' : diff > 0 ? 'up' : 'down' }
}

/** 12 trailing weeks (oldest first): share of days hit, null where nothing was due */
export const weekStrip = r => Array.from({ length: 12 }, (_, i) => share(r.cells.slice(r.cells.length - (12 - i) * 7, r.cells.length - (11 - i) * 7)))

/** steadiest first; new rows and rows with no data in the range last */
export const sortRows = (rows, range) => rows.map(r => [r, summarize(r, range).pct ?? -1]).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map(x => x[0])

/** `weeks` whole weeks of one row for the heatmap, first weekday first, ending with this week: { k, s (share | null), future } */
export function heatCells(r, weekStart, weeks = 13) {
  const today = r.cells.at(-1).k, ahead = 6 - lead(today, weekStart)
  const past = r.cells.slice(-(weeks * 7 - ahead)).map(c => ({ k: c.k, s: c.d > 0 ? c.h / c.d : null }))
  return [...past, ...Array.from({ length: ahead }, (_, i) => ({ k: plus(today, i + 1), s: null, future: true }))]
}

/** habits on one day: h/d = weighted hits and due (weekly targets spread a shortfall), done/due = habit counts; null if nothing was due */
export function dayScore(habits, habitDone, key, { weekStart = 1, today = dayKey() } = {}) {
  let h = 0, d = 0, done = 0, due = 0
  for (const x of habits) {
    const c = habitCells(x, [key], today, k => !!habitDone(x, k), weekStart)[0]
    if (!(c.d > 0)) continue
    h += c.h; d += c.d; due++; if (c.h) done++
  }
  return due ? { h, d, done, due } : null
}

/** 53 weeks (371 days) of habit scores, first weekday first, ending with this week: { k, s, h, d, done, due, future } */
export function yearCells({ habits = [], habitDone, today, weekStart = 1 }) {
  const start = plus(today, -lead(today, weekStart) - 52 * 7)
  return Array.from({ length: 371 }, (_, i) => {
    const k = plus(start, i)
    if (k > today) return { k, s: null, future: true }
    const sc = dayScore(habits, habitDone, k, { weekStart, today })
    return sc ? { k, s: sc.h / sc.d, ...sc } : { k, s: null }
  })
}

/** of the last `n` full weeks with anything due (this week left out), how many had at least 80% of due habits done */
export function steadyWeeks(cells, n = 12) {
  const weeks = []
  for (let i = 0; i + 7 < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  let steady = 0, of = 0
  for (const w of weeks.slice(-n)) {
    const d = w.reduce((a, c) => a + (c.d || 0), 0)
    if (!d) continue
    of++
    if (w.reduce((a, c) => a + (c.h || 0), 0) / d >= STEADY) steady++
  }
  return { steady, of }
}

/** one line for a tapped day: 'Tue, Nov 3 · 5 of 6 habits · 40m focus · mood Good' */
export function dayLine(key, { score, focus, mood } = {}) {
  const parts = [parseKey(key).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })]
  if (score) parts.push(`${score.done} of ${score.due} habit${score.due === 1 ? '' : 's'}`)
  if (focus > 0) parts.push(`${fmtMin(focus)} focus`)
  if (MOODS[mood - 1]) parts.push(`mood ${MOODS[mood - 1][1]}`)
  return parts.length > 1 ? parts.join(' · ') : `${parts[0]} · Nothing due`
}
