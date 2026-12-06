// Goals, tracked: a parsed rule (goalParse.js) + usage days + sleep -> today's status and a soft-fail history.
// Pure. Status: 'ok' (on track / met) | 'risk' (at risk, still within) | 'broken' | 'na' (not trackable) | 'off' (not scheduled)
// ctx: { days: phone.days, apps, overrides, native, now (ms), sleepFor?(k) -> ms, wakeFor?(k) -> ms epoch,
//        habitDone?(k), habitDue?(k) }   (sleep/wake come from the sleep log when that feature is present)
import { categorize } from './phone.js'
import { addDays, dayKey, parseKey } from './store.js'
import { resolveApps, fmtMin, fmtTime } from './goalParse.js'

const M = 60000
const GRACE = 2         // minutes of use inside a "no X" window that still count as kept (a glance, a notification)
const DOWN_GRACE = 5    // phone down: setting an alarm, a last message
const SLEEP_GRACE = 15  // sleep: a few minutes short still counts
const DAY_START = 4 * 60 // "before 11am" means this morning, not last night after midnight
const PHONE_KINDS = new Set(['appLimit', 'appWindow', 'phoneDown'])

const mins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const shift = (k, n) => dayKey(addDays(parseKey(k), n))
const epoch = (k, m) => { const d = parseKey(k); d.setHours(0, m, 0, 0); return d.getTime() }
const minOfDay = t => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes() }
const sum = a => a.reduce((s, x) => s + x, 0)
const res = (status, note = '', approx = false) => ({ status, note, approx })

// per-app timing fields from newer Android builds (same contract as phone.js firstUseOf/appHourly in
// feature q-native-usage-timing); older stored days lack them and fall back to the all-apps hourly approximation
const firstUseOf = (day, pkg) => { const t = day?.apps?.[pkg]?.firstUse; return typeof t === 'number' && t > 0 ? t : null }
const appHourly = (day, pkg) => { const h = day?.apps?.[pkg]?.hourly; return Array.isArray(h) && h.length === 24 ? h : null }

/** minutes of use between two minute-of-day marks from 24 hourly ms buckets (partial hours pro-rated) */
export function appMinutesIn(hourly, from, to) {
  if (!Array.isArray(hourly)) return 0
  let ms = 0
  for (let h = Math.floor(from / 60); h < 24 && h * 60 < to; h++) {
    const a = Math.max(from, h * 60), b = Math.min(to, h * 60 + 60)
    if (b > a) ms += (hourly[h] || 0) * (b - a) / 60
  }
  return Math.round(ms / M * 10) / 10
}

/** the packages a rule watches right now: names re-resolved against today's app list, plus categories */
function targets(rule, ctx) {
  const apps = ctx.apps || {}
  const cats = new Set(rule.cats || [])
  const catLabels = new Set(['Social media', 'Games', 'Video apps', 'Shopping apps', 'Messaging'])
  const named = (rule.apps || []).filter(a => !(cats.size && catLabels.has(a)))
  const { pkgs, missing } = resolveApps(named, apps)
  if (cats.size) for (const pkg of Object.keys(apps)) if (cats.has(categorize(pkg, apps[pkg], ctx.overrides || {})) && !pkgs.includes(pkg)) pkgs.push(pkg)
  // usage days may list apps not in the label map; categories still apply to them
  if (cats.size) for (const d of Object.values(ctx.days || {})) for (const pkg of Object.keys(d?.apps || {}))
    if (!pkgs.includes(pkg) && cats.has(categorize(pkg, apps[pkg], ctx.overrides || {}))) pkgs.push(pkg)
  return { pkgs, missing, whole: !(rule.apps || []).length }
}
const appMs = (day, pkgs) => sum(pkgs.map(p => day?.apps?.[p]?.ms || 0))

/** longest screen-off gap overlapping the night before `k` (18:00 the day before to 12:00), or null */
function nightGap(ctx, k) {
  const prev = ctx.days?.[shift(k, -1)], cur = ctx.days?.[k]
  const from = epoch(shift(k, -1), 18 * 60), to = epoch(k, 12 * 60)
  let best = null
  for (const g of [...(prev?.screenOff || []), ...(cur?.screenOff || [])]) {
    if (!Array.isArray(g) || !(g[1] > g[0]) || g[0] >= to || g[1] <= from) continue
    if (!best || g[1] - g[0] > best.ms) best = { start: g[0], end: g[1], ms: g[1] - g[0] }
  }
  return best
}

// ---- per kind: (rule, ctx, k, live) where live = minute of day now if k is today, else null (whole day) ----
function appLimit(rule, ctx, k, live) {
  const day = ctx.days?.[k], t = targets(rule, ctx)
  const used = (t.whole ? day.totalMs || 0 : appMs(day, t.pkgs)) / M
  const cap = rule.minutes
  if (cap === 0) return used > GRACE ? res('broken', `${fmtMin(used)} used`) : res('ok', live != null ? 'Not opened today' : 'Not opened')
  if (used > cap) return res('broken', `${fmtMin(used)} used · ${fmtMin(used - cap)} over`)
  return res(used >= cap * 0.8 ? 'risk' : 'ok', `${fmtMin(used)} used · ${fmtMin(cap - used)} left`)
}

/** minutes the rule's apps were used between from..to (minutes of day k); approx when only all-apps hourly was available */
function usedIn(rule, ctx, k, from, to) {
  const day = ctx.days?.[k]
  if (!day) return { used: 0, approx: false }
  const t = targets(rule, ctx)
  if (t.whole) return { used: appMinutesIn(day.hourly, from, to), approx: from % 60 !== 0 || to % 60 !== 0 }
  let used = 0, approx = false
  const allMin = appMinutesIn(day.hourly, 0, 24 * 60)
  for (const p of t.pkgs) {
    const ms = day.apps?.[p]?.ms || 0
    if (!ms) continue
    const h = appHourly(day, p), first = firstUseOf(day, p)
    if (h) used += appMinutesIn(h, from, to)
    else if (first != null && minOfDay(first) >= from && minOfDay(first) >= to) continue     // first opened after the window
    else if (first != null && minOfDay(first) >= from && ms < M) continue                    // a glance, under a minute all day
    else if (first != null && minOfDay(first) >= from) used += ms / M                         // opened inside the window, no finer data
    else { approx = true; used += allMin ? ms / M * appMinutesIn(day.hourly, from, to) / allMin : 0 }
  }
  return { used: Math.round(used * 10) / 10, approx }
}

function appWindow(rule, ctx, k, live) {
  const name = rule.apps?.length ? rule.apps.join(', ') : 'Phone'
  if (rule.before) {
    const end = mins(rule.before), to = live != null ? Math.min(live, end) : end
    const { used, approx } = live != null && live < end ? usedSoFar(rule, ctx, k) : usedIn(rule, ctx, k, DAY_START, to)
    if (used > GRACE) return res('broken', `${name} used before ${fmtTime(rule.before)}`, approx)
    return res('ok', live != null && live < end ? `${fmtMin(end - live)} to go` : `Kept until ${fmtTime(rule.before)}`, approx)
  }
  const start = mins(rule.after)
  if (live != null && live < start) return res('ok', `Starts at ${fmtTime(rule.after)}`)
  const { used, approx } = usedIn(rule, ctx, k, start, live != null ? Math.min(live + 1, 24 * 60) : 24 * 60)
  if (used > GRACE) return res('broken', `${fmtMin(used)} after ${fmtTime(rule.after)}`, approx)
  return res('ok', live != null ? `Holding since ${fmtTime(rule.after)}` : `Kept after ${fmtTime(rule.after)}`, approx)
}
// today, before the window ends: everything used today (after the night) is inside it
function usedSoFar(rule, ctx, k) {
  const day = ctx.days?.[k], t = targets(rule, ctx)
  if (t.whole) return { used: appMinutesIn(day?.hourly, DAY_START, 24 * 60), approx: false }
  const r = usedIn(rule, ctx, k, DAY_START, 24 * 60)
  return r.approx ? { used: appMs(day, t.pkgs) / M, approx: false } : r
}

function phoneDown(rule, ctx, k, live) {
  const t = mins(rule.before), late = t < 12 * 60   // 00:30 means after midnight, on the next calendar day
  if (live != null && !late) {
    if (live < t) return res(t - live <= 30 ? 'risk' : 'ok', `${fmtMin(t - live)} to go`)
  } else if (live != null && late) return res('ok', `Down by ${fmtTime(rule.before)} tonight`)
  const day = ctx.days?.[k], next = ctx.days?.[shift(k, 1)]
  const nightUse = next ? appMinutesIn(next.hourly, late ? t : 0, DAY_START) : 0
  if (!late && day?.lastOff > 0 && minOfDay(day.lastOff) <= t && new Date(day.lastOff).getDate() === parseKey(k).getDate() && nightUse <= DOWN_GRACE)
    return res('ok', `Down at ${fmtTime(clock(day.lastOff))}`)
  const evening = late ? 0 : appMinutesIn(day?.hourly, t, live != null ? Math.min(live + 1, 24 * 60) : 24 * 60)
  const used = Math.round((evening + nightUse) * 10) / 10
  const approx = t % 60 !== 0
  if (used > DOWN_GRACE) return res('broken', `${fmtMin(used)} on the phone after ${fmtTime(rule.before)}`, approx)
  return res('ok', live != null ? 'Phone down' : `Down by ${fmtTime(rule.before)}`, approx)
}
const clock = ms => { const m = minOfDay(ms); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

function wake(rule, ctx, k, live) {
  const t = mins(rule.before)
  let at = ctx.wakeFor?.(k), approx = false
  if (!(at > 0)) { const g = nightGap(ctx, k); if (g && minOfDay(g.end) < 14 * 60) { at = g.end; approx = true } }
  if (!(at > 0)) {
    const h = ctx.days?.[k]?.hourly
    const first = Array.isArray(h) ? h.findIndex((v, i) => i >= DAY_START / 60 && v > GRACE * M) : -1
    if (first >= 0 && (live == null || first * 60 <= live)) { at = epoch(k, first * 60); approx = true }
  }
  if (at > 0) {
    const m = minOfDay(at)
    return m <= t ? res('ok', `Up at ${fmtTime(clock(at))}`, approx) : approx ? res('na', 'Couldn’t tell when you got up', true) : res('broken', `Up at ${fmtTime(clock(at))}`)
  }
  if (live != null && live < t) return res('ok', `Up by ${fmtTime(rule.before)}`)
  return res('na', 'Couldn’t tell when you got up')
}

function sleep(rule, ctx, k) {
  let ms = ctx.sleepFor?.(k), approx = false
  if (!(ms > 0) && ctx.native !== false) { const g = nightGap(ctx, k); if (g && g.ms >= 3 * 60 * M) { ms = g.ms; approx = true } }
  if (!(ms > 0)) return res('na', 'Log last night’s sleep to track this')
  return res(ms / M >= rule.minutes - SLEEP_GRACE ? 'ok' : 'broken', `Slept ${fmtMin(ms / M)}`, approx)
}

function habit(rule, ctx, k, live) {
  if (!ctx.habitDone) return res('na', 'Add it as a habit to track it')
  if (ctx.habitDue && !ctx.habitDue(k)) return res('off', 'Not due')
  if (ctx.habitDone(k)) return res('ok', 'Done')
  return live != null ? res('ok', 'Not yet today') : res('broken', 'Missed')
}

/** today's (or day k's) status for one rule */
export function goalStatus(rule, ctx, k) {
  if (!rule) return res('na', 'Not a goal I can track')
  const now = ctx.now ?? Date.now()
  const live = k === dayKey(new Date(now)) ? minOfDay(now) : null
  if (rule.days && !rule.days.includes(parseKey(k).getDay())) return res('off', 'Rest day')
  if (rule.kind === 'habit') return habit(rule, ctx, k, live)
  if (rule.kind === 'sleep') return sleep(rule, ctx, k)
  if (rule.kind === 'wake') return wake(rule, ctx, k, live)
  if (PHONE_KINDS.has(rule.kind)) {
    if (!ctx.native) return res('na', 'Needs Android')
    if (rule.apps?.length) {
      const t = targets(rule, ctx)
      if (!t.pkgs.length) return res('na', `${t.missing.join(', ') || rule.apps.join(', ')} not tracked yet`)
    }
    const day = ctx.days?.[k]
    if (!day?.available) return res('na', 'No usage data yet')
    if (rule.kind === 'appLimit') return appLimit(rule, ctx, k, live)
    if (rule.kind === 'appWindow') return appWindow(rule, ctx, k, live)
    return phoneDown(rule, ctx, k, live)
  }
  return res('na', 'Not a goal I can track')
}

/** the last n days before `today` (oldest first) with met true/false/null, plus "hit of the last 7" and streaks */
export function goalHistory(rule, ctx, today, n = 14) {
  const days = []
  for (let i = n; i >= 1; i--) {
    const k = shift(today, -i), s = goalStatus(rule, { ...ctx, now: epoch(today, 12 * 60) }, k)
    days.push({ k, met: s.status === 'ok' || s.status === 'risk' ? true : s.status === 'broken' ? false : null })
  }
  const tracked = days.filter(d => d.met != null)
  const week = days.slice(-7).filter(d => d.met != null)
  let streak = 0, best = 0, run = 0
  for (const d of tracked) { run = d.met ? run + 1 : 0; best = Math.max(best, run) }
  for (let i = tracked.length - 1; i >= 0 && tracked[i].met; i--) streak++
  return { days, hit: week.filter(d => d.met).length, of: week.length, streak, best }
}

export const statusWord = s => ({ ok: 'On track', risk: 'At risk', broken: 'Off track', na: 'Not tracked', off: 'Rest day' })[s] || ''
/** "4 of the last 5 days" (soft-fail framing), or '' with too little history */
export const historyLine = h => (h.of >= 2 ? `${h.hit} of the last ${h.of} days${h.best >= 2 ? ` · best streak ${h.best}` : ''}` : '')
