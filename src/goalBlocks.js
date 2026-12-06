// Goals that enforce themselves: enforced goal rules (goalParse.js) -> blocker windows and limits.
// Pure. The result rides along in the blocker config (setBlocker) and BlockerService applies it:
//   windows: [{ pkgs, from: 'HH:MM', to: 'HH:MM', days: [0-6] | null, goal, text }]  (to < from wraps past midnight, '24:00' = end of day)
//   limits:  [{ pkgs, minutes, days, goal, text }]  (minutes shared by all pkgs, via the per-app daily limit path)
import { categorize } from './phone.js'
import { resolveApps, fmtTime, fmtMin } from './goalParse.js'

const NIGHT_END = '04:00' // "no TikTok after 9pm" holds through the night, like goalEval's day start
const CAT_LABELS = new Set(['Social media', 'Games', 'Video apps', 'Shopping apps', 'Messaging'])
const mins = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : NaN }

/** app-specific window or limit goals can be enforced; the whole phone can't be blocked */
export const enforceable = r => !!r && (r.kind === 'appWindow' || r.kind === 'appLimit') && (r.apps || []).length > 0

/** the packages an enforced goal blocks now: names re-resolved against today's apps, plus categories */
export function goalPkgs(rule, ctx = {}) {
  if (!enforceable(rule)) return []
  const apps = ctx.apps || {}, overrides = ctx.overrides || {}
  const cats = new Set(rule.cats || [])
  const { pkgs } = resolveApps(rule.apps.filter(a => !(cats.size && CAT_LABELS.has(a))), apps)
  if (cats.size) {
    const seen = new Set([...Object.keys(apps), ...Object.values(ctx.days || {}).flatMap(d => Object.keys(d?.apps || {}))])
    for (const pkg of seen) if (!pkgs.includes(pkg) && cats.has(categorize(pkg, apps[pkg], overrides))) pkgs.push(pkg)
  }
  return pkgs
}

/** one rule + its packages -> { windows, limits } */
export function ruleBlocks(rule, pkgs) {
  const out = { windows: [], limits: [] }
  if (!enforceable(rule) || !pkgs?.length) return out
  const days = rule.days || null
  if (rule.kind === 'appLimit') {
    if (rule.minutes > 0) out.limits.push({ pkgs, minutes: rule.minutes, days })
    else out.windows.push({ pkgs, from: '00:00', to: '24:00', days })
  } else if (rule.before) out.windows.push({ pkgs, from: '00:00', to: rule.before, days })
  else if (rule.after) out.windows.push({ pkgs, from: rule.after, to: rule.after === NIGHT_END ? '24:00' : NIGHT_END, days })
  return out
}

/** every enforced, active goal -> blocker windows and limits (tagged with the goal for the pause screen) */
export function goalBlocks(goals, ctx) {
  const out = { windows: [], limits: [] }
  for (const g of goals || []) {
    if (!g?.enforce || g.paused) continue
    const b = ruleBlocks(g.rule, goalPkgs(g.rule, ctx)), tag = { goal: g.id, text: g.rule?.text || g.text || '' }
    b.windows.forEach(w => out.windows.push({ ...w, ...tag }))
    b.limits.forEach(l => out.limits.push({ ...l, ...tag }))
  }
  return out
}

/** what native gets: the blocker store as is, plus goal windows and limits (old fields keep their meaning) */
export const blockerConfig = (blocker, goals, ctx) => ({ ...blocker, ...goalBlocks(goals, ctx) })

/** is a window holding at `date`? days count from the window's start, so 02:00 Saturday is Friday's night */
export function windowActive(w, date = new Date()) {
  const from = mins(w?.from), to = mins(w?.to)
  if (!(from >= 0) || !(to >= 0) || from === to || !w.pkgs?.length) return false
  const now = date.getHours() * 60 + date.getMinutes(), dow = date.getDay()
  const on = d => !w.days || w.days.includes(d)
  if (from < to) return now >= from && now < to && on(dow)
  return (now >= from && on(dow)) || (now < to && on((dow + 6) % 7))
}

/** one plain line under the Enforce toggle */
export function blockLine(r) {
  if (!enforceable(r)) return ''
  const n = r.apps.join(', ')
  if (r.kind === 'appLimit') return r.minutes > 0 ? `${n} is blocked after ${fmtMin(r.minutes)} a day` : `${n} is blocked all day`
  return r.before ? `${n} is blocked until ${fmtTime(r.before)}` : `${n} is blocked after ${fmtTime(r.after)}`
}
