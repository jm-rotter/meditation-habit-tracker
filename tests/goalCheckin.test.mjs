import { checkin } from '../src/goalCheckin.js'
import { goalStatus } from '../src/goalEval.js'
import { parseGoal } from '../src/goalParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const M = 60000, T = '2026-12-07'
const YT = 'com.google.android.youtube', IG = 'com.instagram.android'
const APPS = { [YT]: { label: 'YouTube' }, [IG]: { label: 'Instagram' } }
const at = (h, m = 0) => new Date(2026, 11, 7, h, m).getTime()
const hourly = Array(24).fill(0)
const day = apps => ({ date: T, available: true, totalMs: 0, hourly, apps })
const ctx = days => ({ days: { [T]: days }, apps: APPS, native: true, now: at(21) })
const goal = (text, extra = {}) => ({ id: 'g', rule: parseGoal(text, APPS), ...extra })
const run = (g, d) => checkin(g, goalStatus(g.rule, ctx(d), T), T)

const over = day({ [YT]: { ms: 72 * M, launches: 4 } })
eq('limit broken -> kind line + block', run(goal('under 1h of YouTube'), over), { text: 'Over by 12m today. Tomorrow is a fresh start.', canBlock: true, app: YT })
eq('limit kept -> null', run(goal('under 1h of YouTube'), day({ [YT]: { ms: 30 * M } })), null)
eq('dismissed today -> null', run(goal('under 1h of YouTube', { dismissedOn: T }), over), null)
eq('dismissed yesterday -> shown', run(goal('under 1h of YouTube', { dismissedOn: '2026-12-06' }), over)?.canBlock, true)
const early = day({ [IG]: { ms: 10 * M, launches: 2, firstUse: at(8, 10), hourly: hourly.map((_, i) => (i === 8 ? 10 * M : 0)) } })
eq('before-time broken -> line + block', run(goal('no Instagram before 11am'), early), { text: 'Instagram before 11:00 am today. Tomorrow is a fresh start.', canBlock: true, app: IG })
eq('after-window goal -> null', run(goal('no Instagram after 9pm'), day({ [IG]: { ms: 30 * M, hourly: hourly.map((_, i) => (i === 21 ? 30 * M : 0)) } })), null)
eq('whole-phone limit has no app to block', run(goal('under 1h on my phone'), { ...day({}), totalMs: 90 * M })?.canBlock, false)
eq('off-Android (na) -> null', checkin(goal('under 1h of YouTube'), { status: 'na', note: 'Needs Android' }, T), null)
eq('no goal -> null', checkin(null, { status: 'broken' }, T), null)
console.log(`goalCheckin: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
