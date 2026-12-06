// Consistency across everything the app tracks. Pure: data + today -> rows.
// A row has `cells` for the last 180 days (oldest first): { k, h, d } = hits and due that day (d: 0 = not applicable).
import { addDays, dayKey, parseKey } from './store.js'
import { isPaused, isSkipped, scheduleOf, isScheduled, weekKeys } from './habitStats.js'
import { bedMinutes } from './sleepLog.js'

export const DAYS = 180
const H = 36e5
const FLAT = 3 // percentage points

const daysTo = today => Array.from({ length: DAYS }, (_, i) => dayKey(addDays(parseKey(today), i - (DAYS - 1))))
const cell = (k, h, d) => ({ k, h, d })
const dayOf = ts => dayKey(new Date(ts))

/** hit (1) / miss (0) / n.a. (null) per day -> cells. Days before `from` are n.a. */
const simple = (keys, from, fn) => keys.map(k => { const v = k < from ? null : fn(k); return v == null ? cell(k, 0, 0) : cell(k, v ? 1 : 0, 1) })

function habitCells(h, keys, today, done, ws) {
  const first = [h.created || today, ...Object.keys(h.done || {})].sort()[0]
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

const row = (id, name, kind, cells) => cells.some(c => c.d > 0) ? { id, name, kind, cells } : null

export function consistencyRows({ today, habits = [], habitDone, sleep = {}, moods = {}, focusByDay = {}, tasks = [], phoneDays = {}, journal = [], settings = {}, weekStart = 1 }) {
  const keys = daysTo(today)
  const rows = []
  for (const h of habits) rows.push(row(h.id, h.name, 'habit', habitCells(h, keys, today, k => !!habitDone(h, k), weekStart)))

  const firstOf = set => [...set].sort()[0] || '9999'
  const activity = (id, name, set) => rows.push(row(id, name, 'life', simple(keys, firstOf(set), k => set.has(k))))
  activity('mood', 'Mood logged', new Set(Object.keys(moods).filter(k => moods[k])))
  activity('focus', 'Focus session', new Set(Object.keys(focusByDay).filter(k => focusByDay[k] > 0)))
  const taskDays = new Set()
  for (const t of tasks) for (const ts of [t.doneAt, ...(t.completions || [])]) if (ts > 0) taskDays.add(dayOf(ts))
  activity('tasks', 'Tasks done', taskDays)
  activity('journal', 'Journal', new Set(journal.map(j => j.date).filter(Boolean)))

  const target = (settings.sleepTarget || 8) * H
  const nights = Object.entries(sleep).filter(([k, e]) => e?.ms > 0 && k <= today)
  const hours = new Map(nights.map(([k, e]) => [k, e.ms >= target]))
  rows.push(row('sleep-hours', 'Sleep hours', 'life', simple(keys, firstOf(hours.keys()), k => hours.get(k) ?? null)))
  const beds = nights.filter(([, e]) => e.bed > 0).map(([k, e]) => [k, bedMinutes(e.bed)])
  if (beds.length >= 4) {
    const usual = beds.reduce((s, [, m]) => s + m, 0) / beds.length
    const near = new Map(beds.map(([k, m]) => [k, Math.abs(m - usual) <= 45]))
    rows.push(row('sleep-bed', 'Regular bedtime', 'life', simple(keys, firstOf(near.keys()), k => near.get(k) ?? null)))
  }

  if (settings.screenGoal > 0) {
    const ok = new Map(Object.entries(phoneDays).filter(([, d]) => d?.available && !d.partial).map(([k, d]) => [k, d.totalMs <= settings.screenGoal * 6e4]))
    rows.push(row('phone', 'Phone under limit', 'life', simple(keys, firstOf(ok.keys()), k => ok.get(k) ?? null)))
  }
  return rows.filter(Boolean)
}

const share = cells => { const d = cells.reduce((a, c) => a + c.d, 0); return d > 0 ? cells.reduce((a, c) => a + c.h, 0) / d : null }

/** pct (0-100) over the last `range` days, vs the `range` days before: trend 'up' | 'down' | 'flat' | null */
export function summarize(r, range) {
  const n = r.cells.length
  const cur = share(r.cells.slice(n - range)), prev = share(r.cells.slice(Math.max(0, n - 2 * range), n - range))
  const pct = cur == null ? null : cur * 100
  const diff = pct != null && prev != null ? pct - prev * 100 : null
  return { pct, prev: prev == null ? null : prev * 100, trend: diff == null ? null : Math.abs(diff) < FLAT ? 'flat' : diff > 0 ? 'up' : 'down' }
}

/** 12 trailing weeks (oldest first): share of days hit, null where nothing was due */
export const weekStrip = r => Array.from({ length: 12 }, (_, i) => share(r.cells.slice(r.cells.length - (12 - i) * 7, r.cells.length - (11 - i) * 7)))

/** steadiest first; rows with no data in the range last */
export const sortRows = (rows, range) => rows.map(r => [r, summarize(r, range).pct ?? -1]).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).map(x => x[0])

/** last `days` cells for the day-level heatmap */
export const lastCells = (r, days = 90) => r.cells.slice(-days)
