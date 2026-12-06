import { windDown, windDownLabel } from '../src/windDown.js'
import { MEDITATIONS, BREATHING } from '../src/content.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const at = h => new Date(2026, 11, 6, h)
const S = (title, kind, minutes) => ({ title, kind, minutes, ts: 1 })
const w = (o = {}) => windDown({ now: at(21), mood: 3, sessions: [], ...o })

eq('hidden before 8pm', w({ now: at(19) }), null)
eq('hidden at midday', w({ now: at(12) }), null)
eq('shown at 8pm', !!w({ now: at(20) }), true)
eq('shown after midnight', !!w({ now: at(1) }), true)
eq('hidden at 5am', w({ now: at(5) }), null)
const n = w()
eq('normal mood: sleep guided session', n.kind === 'guided' && n.category === 'Sleep', true)
eq('minutes offered by the session', n.durations.includes(n.minutes), true)
eq('normal mood ~10 min', n.minutes, 10)
const low = w({ mood: 1 })
eq('low mood: breathing', low.kind, 'breath')
eq('low mood: short', low.minutes <= 5 && low.minutes >= 3, true)
eq('mood 2 also calm', w({ mood: 2 }).kind, 'breath')
eq('not repeating last session', w({ sessions: [S(n.title, n.kind, 10)] }).title !== n.title, true)
eq('not repeating last (low mood)', w({ mood: 1, sessions: [S(low.title, 'breath', 5)] }).title !== low.title, true)
eq('empty catalog -> null', windDown({ now: at(21), mood: 3, sessions: [], catalog: [] }), null)
eq('no mood is fine', !!w({ mood: undefined }), true)
eq('label', windDownLabel({ minutes: 5 }), 'Wind down · 5 min')
console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
