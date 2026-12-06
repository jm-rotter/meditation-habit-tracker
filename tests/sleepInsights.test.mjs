process.env.TZ = 'America/New_York'
const { nextDayEffects, sleepDebt, wakeUps, nightsLogged, wakeSummary } = await import('../src/sleepInsights.js')

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const H = 3600000, M = 60000
const key = i => { const d = new Date(2026, 11, 6 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const today = key(0)
const ts = (k, h, m = 0) => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d, h, m).getTime() }

// 12 nights: even days 8h, odd days 6h (days 1..12 back)
const sleep = {}, moods = {}, focus = {}, phoneDays = {}
for (let i = 1; i <= 12; i++) {
  const long = i % 2 === 0, k = key(i)
  sleep[k] = { ms: (long ? 8 : 6) * H }
  moods[k] = long ? 3.2 : 3
  focus[k] = long ? 60 : 20
  phoneDays[k] = { totalMs: (long ? 120 : 160) * M }
}
const fx = nextDayEffects({ sleep, moods, focus, phoneDays }, today)
eq('two lines max, strongest first', fx.map(f => f.metric), ['focus', 'phone'])
eq('focus text', fx[0].text, 'You focus about 40 min more after 7h+ nights.')
eq('phone text', fx[1].text, 'You use your phone about 40 min less after 7h+ nights.')
eq('better/worse values', [fx[0].better, fx[0].worse], [60, 20])
const fx3 = nextDayEffects({ sleep, moods: Object.fromEntries(Object.keys(moods).map(k => [k, sleep[k].ms > 7 * H ? 5 : 3])), focus: {}, phoneDays: {} }, today)
eq('mood text', fx3.map(f => f.text), ['Your mood is about 2 points higher after 7h+ nights.'])
eq('mood singular', nextDayEffects({ sleep, moods: Object.fromEntries(Object.keys(moods).map(k => [k, sleep[k].ms > 7 * H ? 4 : 3])), focus: {}, phoneDays: {} }, today)[0].text, 'Your mood is about 1 point higher after 7h+ nights.')
eq('mood 0.5 gap qualifies', nextDayEffects({ sleep, moods: Object.fromEntries(Object.keys(moods).map(k => [k, sleep[k].ms > 7 * H ? 3.5 : 3])), focus: {}, phoneDays: {} }, today)[0].text, 'Your mood is about 0.5 points higher after 7h+ nights.')
eq('splitH changes the cut', nextDayEffects({ sleep, moods: {}, focus, phoneDays: {} }, today, { splitH: 9 }), [])
eq('fewer than 10 nights: nothing', nextDayEffects({ sleep: Object.fromEntries(Object.entries(sleep).slice(0, 9)), moods, focus, phoneDays }, today), [])
eq('needs 3 days on each side', nextDayEffects({ sleep: Object.fromEntries(Object.entries(sleep).map(([k, v], i) => [k, { ms: (i < 2 ? 6 : 8) * H }])), moods, focus, phoneDays }, today), [])
eq('small differences hidden', nextDayEffects({ sleep, moods: {}, focus: Object.fromEntries(Object.keys(focus).map(k => [k, sleep[k].ms > 7 * H ? 30 : 20])), phoneDays: {} }, today), [])
eq('reverse direction is not claimed', nextDayEffects({ sleep, moods: {}, focus: Object.fromEntries(Object.keys(focus).map(k => [k, sleep[k].ms > 7 * H ? 20 : 60])), phoneDays: {} }, today), [])
eq('today (in progress) excluded from focus and phone', nextDayEffects({ sleep: { ...sleep, [today]: { ms: 8 * H } }, moods: {}, focus: { ...focus, [today]: 0 }, phoneDays: {} }, today)[0].better, 60)
eq('missing data on one metric is skipped', nextDayEffects({ sleep, moods, focus: undefined, phoneDays: undefined }, today).map(f => f.metric), [])
eq('empty', nextDayEffects({ sleep: {}, moods: {}, focus: {}, phoneDays: {} }, today), [])
eq('nightsLogged counts last 60 days', nightsLogged({ ...sleep, [key(90)]: { ms: 7 * H } }, today), 12)

// sleep debt
const wk = ms => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [key(i), { ms }]))
eq('debt: 7 x 7h50 vs 8h', sleepDebt(wk(7 * H + 50 * M), today, 8), { ms: 70 * M, nights: 7, text: '1h 10m short this week' })
eq('debt: on target', sleepDebt(wk(8 * H), today, 8).text, 'On target this week')
eq('debt: surplus is on target', sleepDebt(wk(9 * H), today, 8).ms, 0)
eq('debt: needs 3 nights', sleepDebt({ [key(0)]: { ms: 5 * H } }, today, 8), null)
eq('debt: ignores nights older than 7 days', sleepDebt({ ...wk(8 * H), [key(8)]: { ms: 2 * H } }, today, 8).ms, 0)
eq('debt: counts only logged nights', sleepDebt({ [key(0)]: { ms: 6 * H }, [key(1)]: { ms: 6 * H }, [key(2)]: { ms: 6 * H } }, today, 8).text, '6h short this week')

// wake-ups: screen-on stretch (>= 2 min) between two off gaps, inside [bed, wake]
const bed = ts(key(1), 23), wake = ts(key(0), 7)
const gap = (h1, m1, h2, m2, d = 1) => [ts(key(d), h1, m1), ts(key(d === 1 ? 0 : d), h2, m2)]
const offs = [[ts(key(1), 22, 50), ts(key(0), 2, 0)], [ts(key(0), 2, 5), ts(key(0), 4, 0)], [ts(key(0), 4, 1), ts(key(0), 6, 30)]]
eq('wakeUps: 5 min on counts, 1 min on does not', wakeUps({ bed, wake }, offs), 1)
eq('wakeUps: no intervals = unknown', wakeUps({ bed, wake }, []), null)
eq('wakeUps: intervals elsewhere = unknown', wakeUps({ bed, wake }, [[ts(key(5), 1), ts(key(5), 3)]]), null)
eq('wakeUps: one long gap = zero wakes', wakeUps({ bed, wake }, [[ts(key(1), 22, 50), ts(key(0), 6, 30)]]), 0)
eq('wakeUps: unsorted and overlapping input', wakeUps({ bed, wake }, [offs[2], offs[0], [ts(key(0), 1), ts(key(0), 2, 3)], offs[1]]), 1)
eq('wakeUps: use before bed or after wake not counted', wakeUps({ bed, wake }, [[ts(key(1), 21), ts(key(1), 22)], [ts(key(1), 22, 30), ts(key(0), 6, 30)], [ts(key(0), 7, 30), ts(key(0), 9)]]), 0)
eq('wakeUps: bad night', wakeUps({ bed: 0, wake: 0 }, offs), null)
eq('wakeUps: malformed intervals skipped', wakeUps({ bed, wake }, [null, [1], ['a', 'b'], ...offs]), 1)

// summary: last night + weekly average from stored phone days + sleep entries
const phone = n => ({ date: key(n), screenOff: n === 0 ? offs : [] })
const s = { [key(0)]: { bed, wake, ms: wake - bed } }
eq('wakeSummary: last night and week average', wakeSummary(s, { [key(0)]: phone(0), [key(1)]: { date: key(1), screenOff: [] } }, today), { last: 1, avg: 1, nights: 1 })
eq('wakeSummary: no screenOff data = null', wakeSummary(s, { [key(0)]: { date: key(0) } }, today), null)

console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
