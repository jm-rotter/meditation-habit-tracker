import { suggestGoals, dismissUntil } from '../src/goalSuggest.js'
import { parseGoal } from '../src/goalParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

const TODAY = '2026-03-20'
const APPS = {
  'com.zhiliaoapp.musically': { label: 'TikTok' },
  'com.instagram.android': { label: 'Instagram' },
  'com.android.launcher': { label: 'Launcher', system: true },
  'com.google.android.youtube': { label: 'YouTube' },
}
const at = (k, h) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, h, 0).getTime() }
const key = i => { const d = new Date(2026, 2, 20 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MIN = 60000
// n days (1..n days ago) with the given per-app spec { pkg: { min, hours?: {h: share}, first?: hour } }
function days(n, spec) {
  const out = {}
  for (let i = 1; i <= n; i++) {
    const k = key(i), apps = {}
    for (const [pkg, s] of Object.entries(spec)) {
      const a = { ms: s.min * MIN }
      if (s.hours) { a.hourly = Array(24).fill(0); for (const [h, share] of Object.entries(s.hours)) a.hourly[h] = s.min * MIN * share }
      if (s.first != null) a.firstUse = at(k, s.first)
      apps[pkg] = a
    }
    out[k] = { available: true, totalMs: 0, apps }
  }
  return out
}
const run = (d, goals = [], hidden) => suggestGoals(d, APPS, goals, TODAY, hidden)

eq('under 5 days shows nothing', run(days(4, { 'com.instagram.android': { min: 120 } })), [])
eq('no data shows nothing', run({}), [])
{
  const r = run(days(6, { 'com.instagram.android': { min: 100 } }))
  eq('limit: 70% of 100 rounds down to 60', r.map(s => s.goalText), ['Under 1h of Instagram a day'])
  eq('limit headline', r[0].headline, 'Instagram: 1h 40m a day')
  eq('limit key and app', [r[0].key, r[0].app], ['com.instagram.android', 'Instagram'])
}
eq('limit minimum is 15 minutes', run(days(6, { 'com.instagram.android': { min: 35 } })).map(s => s.goalText), ['Under 15m of Instagram a day'])
eq('apps under 30 min a day are not suggested', run(days(6, { 'com.instagram.android': { min: 29 } })), [])
eq('system apps are never suggested', run(days(6, { 'com.android.launcher': { min: 200 } })), [])
eq('apps that already have a goal are skipped', run(days(6, { 'com.instagram.android': { min: 100 } }), [{ rule: { pkgs: ['com.instagram.android'] } }]), [])
eq('max 2, ranked by average minutes', run(days(6, { 'com.instagram.android': { min: 60 }, 'com.zhiliaoapp.musically': { min: 120 }, 'com.google.android.youtube': { min: 90 } })).map(s => s.app), ['TikTok', 'YouTube'])
{
  const r = run(days(6, { 'com.zhiliaoapp.musically': { min: 110, hours: { 22: 0.3, 23: 0.3, 1: 0.1, 20: 0.3 } } }))
  eq('late-night pattern when 40%+ is 22:00-02:00', r.map(s => s.goalText), ['No TikTok after 10pm'])
  eq('late headline', r[0].headline, 'TikTok: 1h 50m a day, mostly after 10pm')
}
eq('hourly under 40% late falls back to a limit', run(days(6, { 'com.zhiliaoapp.musically': { min: 100, hours: { 22: 0.2, 14: 0.8 } } })).map(s => s.goalText), ['Under 1h of TikTok a day'])
{
  const r = run(days(6, { 'com.instagram.android': { min: 80, first: 7 } }))
  eq('morning use: first opened before 9am most days', r.map(s => s.goalText), ['No Instagram before 9am'])
  eq('morning headline', r[0].headline, 'Instagram: 1h 20m a day, often before 9am')
}
eq('first use at midday is not a morning pattern', run(days(6, { 'com.instagram.android': { min: 80, first: 12 } })).map(s => s.goalText), ['Under 45m of Instagram a day'])
eq('dismissed until a later day is hidden', run(days(6, { 'com.instagram.android': { min: 100 } }), [], { 'com.instagram.android': '2026-04-01' }), [])
eq('dismissal that has expired shows again', run(days(6, { 'com.instagram.android': { min: 100 } }), [], { 'com.instagram.android': '2026-03-20' }).length, 1)
eq('dismissUntil is 30 days ahead', dismissUntil(TODAY), '2026-04-19')
eq('unavailable days are not counted', run({ ...days(4, { 'com.instagram.android': { min: 100 } }), [key(5)]: { available: false, apps: {} }, [key(6)]: { available: false, apps: {} } }), [])
for (const spec of [{ min: 100 }, { min: 100, first: 7 }, { min: 100, hours: { 23: 1 } }]) {
  const s = run(days(6, { 'com.zhiliaoapp.musically': spec }))[0]
  eq('goal text round-trips through parseGoal', parseGoal(s.goalText, APPS)?.pkgs, ['com.zhiliaoapp.musically'])
}

console.log(`goalSuggest: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
