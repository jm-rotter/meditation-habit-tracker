import { goalStatus, goalHistory, appMinutesIn, statusWord } from '../src/goalEval.js'
import { parseGoal } from '../src/goalParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const pick = (r, ...ks) => Object.fromEntries(ks.map(k => [k, r[k]]))

// 2026-12-07 is a Monday
const MON = '2026-12-07', SUN = '2026-12-06', SAT = '2026-12-05', TUE = '2026-12-08'
const at = (k, h, m = 0) => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d, h, m).getTime() }
const M = 60000
const hours = spec => { const a = Array(24).fill(0); for (const [h, min] of Object.entries(spec)) a[h] = min * M; return a }
const IG = 'com.instagram.android', YT = 'com.google.android.youtube', TT = 'com.zhiliaoapp.musically'
const APPS = { [IG]: { label: 'Instagram' }, [YT]: { label: 'YouTube' }, [TT]: { label: 'TikTok' } }
const day = (date, { hourly = {}, apps = {}, ...rest } = {}) => {
  const h = hours(hourly)
  return { date, available: true, totalMs: h.reduce((a, b) => a + b, 0), nightMs: h.slice(0, 5).reduce((a, b) => a + b, 0), hourly: h, apps, ...rest }
}
const ctx = (days, extra = {}) => ({ days: Object.fromEntries(days.map(d => [d.date, d])), apps: APPS, native: true, now: at(MON, 23, 59), ...extra })
const S = (text, c, k = MON) => goalStatus(parseGoal(text, APPS), c, k)

// ---- app limits ----
const limDay = day(MON, { hourly: { 9: 30, 20: 30 }, apps: { [YT]: { ms: 40 * M, launches: 3 }, [IG]: { ms: 10 * M, launches: 2 } } })
eq('limit under -> on track', pick(S('under 1h of YouTube', ctx([limDay])), 'status', 'approx'), { status: 'ok', approx: false })
eq('limit note says used and left', S('under 1h of YouTube', ctx([limDay], { now: at(MON, 14) })).note, '40m used · 20m left')
eq('limit 80%+ -> at risk', S('max 45 min of youtube', ctx([limDay])).status, 'risk')
eq('limit over -> broken', S('max 30 min of youtube', ctx([limDay])).status, 'broken')
eq('two apps add up', S('under 45m of youtube and instagram', ctx([limDay])).status, 'broken')
eq('whole phone uses totalMs', S('screen time under 1h', ctx([limDay])).status, 'risk')
eq('zero limit: any use breaks', S('no instagram on mondays', ctx([limDay])).status, 'broken')
eq('zero limit: untouched app is fine', S('no tiktok on mondays', ctx([limDay])).status, 'ok')
eq('category limit', S('under 5 min of social media', ctx([limDay])).status, 'broken')

// ---- days filter, web, missing apps, no data ----
eq('rest day when not scheduled', S('max 30 min of youtube on weekends', ctx([limDay])).status, 'off')
eq('web: needs Android', S('under 1h of YouTube', ctx([limDay], { native: false })), { status: 'na', note: 'Needs Android', approx: false })
eq('unresolved app: not tracked yet', S('under 1h of Duolingo', ctx([limDay])), { status: 'na', note: 'Duolingo not tracked yet', approx: false })
eq('app re-resolves when apps list arrives', goalStatus(parseGoal('under 30m of youtube'), ctx([limDay]), MON).status, 'broken')
eq('no data for the day', S('under 1h of YouTube', ctx([])).status, 'na')

// ---- time windows: precise from per-app timing ----
const igLate = day(MON, { hourly: { 8: 5, 12: 20 }, apps: { [IG]: { ms: 20 * M, launches: 1, firstUse: at(MON, 12, 5), hourly: hours({ 12: 20 }) } } })
eq('before: first use after the time -> ok, precise', pick(S('no Instagram before 11am', ctx([igLate])), 'status', 'approx'), { status: 'ok', approx: false })
const igEarly = day(MON, { hourly: { 8: 5, 12: 20 }, apps: { [IG]: { ms: 25 * M, launches: 2, firstUse: at(MON, 8, 10), hourly: hours({ 8: 5, 12: 20 }) } } })
eq('before: used in window -> broken', S('no Instagram before 11am', ctx([igEarly])).status, 'broken')
eq('before: firstUse alone (no hourly) decides', S('no Instagram before 11am', ctx([day(MON, { hourly: { 8: 1 }, apps: { [IG]: { ms: 40000, launches: 1, firstUse: at(MON, 8, 20) } } })])).status, 'ok')
eq('before: night use after midnight does not count', S('no Instagram before 11am', ctx([day(MON, { hourly: { 1: 10, 13: 5 }, apps: { [IG]: { ms: 10 * M, launches: 1, firstUse: at(MON, 1), hourly: hours({ 1: 10 }) } } })])).status, 'ok')
const ttNight = day(MON, { hourly: { 18: 10, 22: 15 }, apps: { [TT]: { ms: 15 * M, launches: 1, hourly: hours({ 22: 15 }) } } })
eq('after: hourly shows use after 9pm -> broken', S('no TikTok after 9pm', ctx([ttNight])).status, 'broken')
eq('after: before the start today -> on track', pick(S('no TikTok after 9pm', ctx([ttNight], { now: at(MON, 15) })), 'status', 'note'), { status: 'ok', note: 'Starts at 9:00 pm' })
eq('appMinutesIn pro-rates a partial hour', appMinutesIn(hours({ 10: 30 }), 10 * 60 + 30, 11 * 60), 15)

// ---- time windows: hourly all-apps approximation ----
const noTiming = day(MON, { hourly: { 9: 30, 14: 30 }, apps: { [IG]: { ms: 20 * M, launches: 2 } } })
eq('before: no timing -> approximate share', pick(S('no Instagram before 11am', ctx([noTiming])), 'status', 'approx'), { status: 'broken', approx: true })
eq('before: app unused -> ok, not approximate', pick(S('no TikTok before 11am', ctx([noTiming])), 'status', 'approx'), { status: 'ok', approx: false })
eq('before: still before the time and used today -> broken', S('no Instagram before 11am', ctx([day(MON, { hourly: { 9: 5 }, apps: { [IG]: { ms: 5 * M, launches: 1 } } })], { now: at(MON, 10) })).status, 'broken')
eq('whole phone before 8am', S('no phone before 8am', ctx([day(MON, { hourly: { 7: 10, 9: 10 } })])).status, 'broken')

// ---- phone down ----
const tue = day(TUE, { hourly: { 0: 0, 8: 10 } })
eq('phone down: quiet after 10:30 -> ok', S('phone down by 10:30pm', ctx([day(MON, { hourly: { 21: 30 } }), tue])).status, 'ok')
eq('phone down: 20m after -> broken', S('phone down by 10pm', ctx([day(MON, { hourly: { 22: 20 } }), tue])).status, 'broken')
eq('phone down: after midnight counts', S('phone down by 11pm', ctx([day(MON, { hourly: { 21: 10 } }), day(TUE, { hourly: { 0: 25 } })])).status, 'broken')
eq('phone down: a quick glance is fine', S('phone down by 10pm', ctx([day(MON, { hourly: { 22: 3 } }), tue])).status, 'ok')
eq('phone down: today, hours to go', pick(S('phone down by 10:30pm', ctx([day(MON, { hourly: { 9: 30 } })], { now: at(MON, 20) })), 'status', 'note'), { status: 'ok', note: '2h 30m to go' })
eq('phone down: today, last 30 minutes -> at risk', S('phone down by 10:30pm', ctx([day(MON, { hourly: { 9: 30 } })], { now: at(MON, 22, 10) })).status, 'risk')
eq('phone down: lastOff before the time is precise', pick(S('phone down by 10:30pm', ctx([day(MON, { hourly: { 22: 10 }, lastOff: at(MON, 22, 20) }), tue])), 'status', 'approx'), { status: 'ok', approx: false })

// ---- sleep and wake ----
const sleepFor = k => ({ [MON]: 8.2 * 60 * M, [SUN]: 6 * 60 * M })[k] ?? null
eq('sleep met', S('sleep 8 hours', ctx([], { sleepFor })).status, 'ok')
eq('sleep short', S('sleep 8 hours', ctx([], { sleepFor }), SUN).status, 'broken')
eq('sleep note shows hours', S('sleep 8 hours', ctx([], { sleepFor }), SUN).note, 'Slept 6h')
eq('sleep 10 min short still counts', S('sleep 8 hours', ctx([], { sleepFor: () => 7.85 * 60 * M })).status, 'ok')
eq('sleep without a log', S('sleep 8 hours', ctx([], { sleepFor: () => null })).status, 'na')
eq('sleep works on web', S('sleep 8 hours', ctx([], { sleepFor, native: false })).status, 'ok')
eq('sleep from screen-off gaps when no log', pick(S('sleep 7 hours', ctx([day(SUN, { screenOff: [[at(SUN, 23), at(MON, 6, 45)]] }), day(MON, { screenOff: [] })])), 'status', 'approx'), { status: 'ok', approx: true })
eq('wake from sleep log', S('wake up by 7am', ctx([], { wakeFor: () => at(MON, 6, 40) })).status, 'ok')
eq('wake late', S('wake up by 7am', ctx([], { wakeFor: () => at(MON, 8, 5) })).status, 'broken')
eq('wake from first phone use is approximate', pick(S('wake up by 7am', ctx([day(MON, { hourly: { 6: 10, 9: 10 } })])), 'status', 'approx'), { status: 'ok', approx: true })
eq('wake today before the time', S('wake up by 7am', ctx([], { now: at(MON, 5) })).status, 'ok')

// ---- habit goals defer to the habit ----
const hab = { habitDone: k => k === MON, habitDue: k => k !== SAT }
eq('habit done', S('meditate every morning', ctx([], hab)).status, 'ok')
eq('habit not done today yet', pick(S('meditate every morning', ctx([], { ...hab, habitDone: () => false, now: at(MON, 9) })), 'status', 'note'), { status: 'ok', note: 'Not yet today' })
eq('habit missed on a past day', S('meditate every morning', ctx([], hab), SUN).status, 'broken')
eq('habit not due', S('meditate every morning', ctx([], hab), SAT).status, 'off')
eq('habit not linked', S('meditate every morning', ctx([])).status, 'na')

// ---- history: soft-fail framing ----
const hist = []
for (let i = 1; i <= 7; i++) { const d = new Date(2026, 11, 7 - i); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; hist.push(day(k, { apps: { [YT]: { ms: (i === 2 || i === 6 ? 90 : 20) * M, launches: 1 } }, hourly: { 12: 20 } })) }
const h = goalHistory(parseGoal('under 1h of youtube', APPS), ctx([...hist, limDay], { now: at(MON, 12) }), MON, 30)
eq('hit of the last 7', [h.hit, h.of], [5, 7])
eq('current streak counts back from yesterday', h.streak, 1)
eq('best streak', h.best, 3)
eq('history oldest first, today excluded', [h.days.length, h.days[h.days.length - 1].k], [30, SUN])
const none = goalHistory(parseGoal('under 1h of youtube', APPS), ctx([]), MON)
eq('no data: nothing counted', [none.hit, none.of, none.best], [0, 0, 0])

// ---- words ----
eq('status words', ['ok', 'risk', 'broken', 'na', 'off'].map(statusWord), ['On track', 'At risk', 'Off track', 'Not tracked', 'Rest day'])

console.log(`${fail ? '✗' : '✓'} goalEval: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
