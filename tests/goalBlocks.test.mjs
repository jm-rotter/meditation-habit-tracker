import { enforceable, goalPkgs, ruleBlocks, goalBlocks, blockerConfig, windowActive, blockLine } from '../src/goalBlocks.js'
import { parseGoal } from '../src/goalParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const YT = 'com.google.android.youtube', IG = 'com.instagram.android', TT = 'com.zhiliaoapp.musically', FB = 'com.facebook.katana'
const APPS = { [YT]: { label: 'YouTube' }, [IG]: { label: 'Instagram' }, [TT]: { label: 'TikTok' }, [FB]: { label: 'Facebook' } }
const ctx = { apps: APPS, overrides: {}, days: {} }
const rule = t => parseGoal(t, APPS)
const goal = (id, t, extra = {}) => ({ id, text: t, rule: rule(t), enforce: true, ...extra })

// enforceable: app-specific windows and limits only
eq('window app', enforceable(rule('No Instagram before 11am')), true)
eq('limit app', enforceable(rule('Under 1h of YouTube a day')), true)
eq('no app at all', enforceable(rule('No TikTok')), true)
eq('category limit', enforceable(rule('Max 30 min social media')), true)
eq('whole phone window', enforceable(rule('No phone before 9am')), false)
eq('phone down', enforceable(rule('Phone down by 10:30pm')), false)
eq('null rule', enforceable(null), false)
eq('habit', enforceable({ kind: 'habit', name: 'Read' }), false)

// packages: names re-resolved against today's apps, plus categories
eq('pkgs named', goalPkgs(rule('No Instagram or TikTok after 10pm'), ctx), [IG, TT])
eq('pkgs category', goalPkgs(rule('Max 30 min social media'), ctx).sort(), [FB, IG, TT].sort())
eq('pkgs missing', goalPkgs(rule('No Fooapp before 9'), ctx), [])
eq('pkgs resolve later', goalPkgs(rule('No Fooapp before 9'), { ...ctx, apps: { ...APPS, 'com.foo.app': { label: 'Fooapp' } } }), ['com.foo.app'])

// rule -> blocks
eq('before', ruleBlocks(rule('No Instagram before 11am'), [IG]), { windows: [{ pkgs: [IG], from: '00:00', to: '11:00', days: null }], limits: [] })
eq('after wraps to early morning', ruleBlocks(rule('No TikTok after 9pm on weekdays'), [TT]), { windows: [{ pkgs: [TT], from: '21:00', to: '04:00', days: [1, 2, 3, 4, 5] }], limits: [] })
eq('after 2am stays in the night', ruleBlocks({ kind: 'appWindow', apps: ['TikTok'], after: '02:00', days: null }, [TT]).windows[0], { pkgs: [TT], from: '02:00', to: '04:00', days: null })
eq('limit', ruleBlocks(rule('Under 1h of YouTube a day'), [YT]), { windows: [], limits: [{ pkgs: [YT], minutes: 60, days: null }] })
eq('no X = all-day window', ruleBlocks(rule('No TikTok'), [TT]), { windows: [{ pkgs: [TT], from: '00:00', to: '24:00', days: null }], limits: [] })
eq('no pkgs -> nothing', ruleBlocks(rule('No Instagram before 11am'), []), { windows: [], limits: [] })
eq('not enforceable -> nothing', ruleBlocks(rule('Phone down by 10:30pm'), [IG]), { windows: [], limits: [] })

// goals -> blocks: only enforced, unpaused, enforceable goals; tagged with goal id + text
const goals = [
  goal('a', 'No Instagram before 11am'),
  goal('b', 'Under 1h of YouTube a day'),
  goal('c', 'No TikTok after 9pm', { enforce: false }),
  goal('d', 'No Facebook before 9am', { paused: true }),
  goal('e', 'Phone down by 10:30pm'),
]
const gb = goalBlocks(goals, ctx)
eq('goal windows', gb.windows, [{ pkgs: [IG], from: '00:00', to: '11:00', days: null, goal: 'a', text: 'No Instagram before 11am' }])
eq('goal limits', gb.limits, [{ pkgs: [YT], minutes: 60, days: null, goal: 'b', text: 'Under 1h of YouTube a day' }])
eq('no goals', goalBlocks(undefined, ctx), { windows: [], limits: [] })

// config: old blocker fields untouched, windows/limits added
const old = { enabled: true, apps: [{ pkg: IG, label: 'Instagram', limit: 15 }], pauseSec: 6, allowMin: 10, strictFocus: true }
const cfg = blockerConfig(old, goals, ctx)
eq('cfg keeps old fields', { ...cfg, windows: undefined, limits: undefined }, { ...old, windows: undefined, limits: undefined })
eq('cfg apps same ref', cfg.apps === old.apps, true)
eq('cfg windows', cfg.windows.length, 1)
eq('cfg limits', cfg.limits.length, 1)
eq('cfg no goals', blockerConfig(old, [], ctx), { ...old, windows: [], limits: [] })

// windowActive: minutes-of-day windows, days 0 = Sunday, after-midnight part belongs to the day before
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m) // Dec 7 2026 = Monday
const w = { pkgs: [IG], from: '00:00', to: '11:00', days: null }
eq('active 10:59', windowActive(w, at(7, 10, 59)), true)
eq('inactive 11:00', windowActive(w, at(7, 11)), false)
eq('active 00:00', windowActive(w, at(7, 0)), true)
const night = { pkgs: [TT], from: '21:00', to: '04:00', days: [1, 2, 3, 4, 5] }
eq('night mon 21:00', windowActive(night, at(7, 21)), true)
eq('night mon 20:59', windowActive(night, at(7, 20, 59)), false)
eq('night tue 03:00 (mon night)', windowActive(night, at(8, 3)), true)
eq('night sat 03:00 (fri night)', windowActive(night, at(12, 3)), true)
eq('night sat 21:00 (rest day)', windowActive(night, at(12, 21)), false)
eq('night mon 03:00 (sun night)', windowActive(night, at(7, 3)), false)
eq('night tue 04:00', windowActive(night, at(8, 4)), false)
const allDay = { pkgs: [TT], from: '00:00', to: '24:00', days: [0, 6] }
eq('all day sun', windowActive(allDay, at(6, 23, 59)), true)
eq('all day mon', windowActive(allDay, at(7, 12)), false)
eq('bad window', windowActive({ pkgs: [], from: 'x', to: '11:00' }, at(7, 9)), false)
eq('empty window', windowActive({ pkgs: [IG], from: '09:00', to: '09:00' }, at(7, 9)), false)

// one line for the Enforce toggle
eq('line before', blockLine(rule('No Instagram before 11am')), 'Instagram is blocked until 11:00 am')
eq('line after', blockLine(rule('No TikTok after 9pm')), 'TikTok is blocked after 9:00 pm')
eq('line limit', blockLine(rule('Under 1h of YouTube a day')), 'YouTube is blocked after 1h a day')
eq('line none', blockLine(rule('No TikTok')), 'TikTok is blocked all day')
eq('line na', blockLine(rule('Phone down by 10:30pm')), '')

console.log(`goalBlocks: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
