// Run in a DST zone so spring-forward / fall-back nights are real.
process.env.TZ = 'America/New_York'
const S = await import('../src/sleepLog.js')
const { estimate, fromClock, clockOf, fmtSleep, fmtTime, sleepFrom, sleepFor, trends, needsCheckin, bedMinutes } = S

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ts = (y, m, d, h, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
const H = 3600000, M = 60000
const day = (date, extra = {}) => ({ date, available: true, firstOn: -1, lastOff: -1, ...extra })

// ---- estimate: approximate from last screen-off to first screen-on
const p1 = day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 20) })
const d1 = day('2026-12-06', { firstOn: ts(2026, 12, 6, 7, 0) })
eq('approx: last off to first on', estimate(p1, d1), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 40 * M, source: 'phone-approx' })
eq('null without previous day', estimate(null, d1), null)
eq('null without today', estimate(p1, null), null)
eq('null when first on missing (-1)', estimate(p1, day('2026-12-06')), null)
eq('null when last off missing', estimate(day('2026-12-05'), d1), null)
eq('null when gap under 3h', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 6, 0, 0) - 30 * M }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 2, 0) })), null)
eq('exactly 3h is allowed', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 0) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 2, 0) }))?.ms, 3 * H)
eq('null when gap over 14h', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 5, 16, 0) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 7, 0) })), null)
// bedtime after midnight: the post-midnight phone use lands in today's firstOn, so the gap is tiny -> ask instead of guessing
eq('midnight: after-midnight use gives no estimate', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 50) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 0, 20) })), null)
eq('wake before bed is rejected', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 6, 8, 0) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 7, 0) })), null)

// ---- DST
eq('spring forward night is 1h shorter', estimate(day('2026-03-07', { lastOff: ts(2026, 3, 7, 23, 0) }), day('2026-03-08', { firstOn: ts(2026, 3, 8, 7, 0) }))?.ms, 7 * H)
eq('fall back night is 1h longer', estimate(day('2026-10-31', { lastOff: ts(2026, 10, 31, 23, 0) }), day('2026-11-01', { firstOn: ts(2026, 11, 1, 7, 0) }))?.ms, 9 * H)

// ---- estimate: screen-off intervals (longest overnight gap)
const iv = [
  [ts(2026, 12, 5, 19, 0), ts(2026, 12, 5, 19, 40)],   // evening, short
  [ts(2026, 12, 5, 23, 10), ts(2026, 12, 6, 6, 50)],   // the night
  [ts(2026, 12, 6, 9, 0), ts(2026, 12, 6, 9, 30)],
]
eq('intervals: longest overnight gap', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 59) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 0, 5), screenOff: iv })),
  { bed: ts(2026, 12, 5, 23, 10), wake: ts(2026, 12, 6, 6, 50), ms: 7 * H + 40 * M, source: 'phone' })
eq('intervals split across both days are combined', estimate(day('2026-12-05', { screenOff: [iv[1]] }), day('2026-12-06', { screenOff: [iv[1], iv[2]] }))?.ms, 7 * H + 40 * M)
eq('intervals accept {off, on} objects', estimate(null, day('2026-12-06', { screenOff: [{ off: iv[1][0], on: iv[1][1] }] }))?.source, 'phone')
eq('a quick night check (2 min) is bridged', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 5, 23, 0), ts(2026, 12, 6, 3, 0)], [ts(2026, 12, 6, 3, 2), ts(2026, 12, 6, 7, 0)]] }))?.ms, 8 * H)
eq('a long night use (20 min) is not bridged', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 5, 23, 0), ts(2026, 12, 6, 3, 0)], [ts(2026, 12, 6, 3, 20), ts(2026, 12, 6, 7, 0)]] }))?.ms, 4 * H)
eq('a long afternoon gap is not the night', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 5, 12, 0), ts(2026, 12, 5, 17, 0)], [ts(2026, 12, 6, 1, 0), ts(2026, 12, 6, 7, 30)]] }))?.ms, 6.5 * H)
eq('intervals: longest under 3h gives null', estimate(day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 0) }), day('2026-12-06', { firstOn: ts(2026, 12, 6, 7, 0), screenOff: [[ts(2026, 12, 6, 1, 0), ts(2026, 12, 6, 3, 0)]] })), null)
eq('empty interval list falls back to approx', estimate(p1, day('2026-12-06', { firstOn: ts(2026, 12, 6, 7, 0), screenOff: [] }))?.source, 'phone-approx')
eq('intervals across spring forward', estimate(null, day('2026-03-08', { screenOff: [[ts(2026, 3, 7, 23, 0), ts(2026, 3, 8, 7, 0)]] }))?.ms, 7 * H)

eq('a weekend sleep-in until 11:30 counts', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 6, 1, 30), ts(2026, 12, 6, 11, 30)]] }))?.ms, 10 * H)
eq('a gap starting after noon is not last night', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 6, 13, 0), ts(2026, 12, 6, 18, 0)]] })), null)
eq('night over 14h gives null', estimate(null, day('2026-12-06', { screenOff: [[ts(2026, 12, 5, 18, 30), ts(2026, 12, 6, 9, 0)]] })), null)

// ---- manual entry from clock times
eq('manual: bed the evening before', fromClock('2026-12-06', '23:20', '07:00'), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 40 * M })
eq('manual: bed after midnight is the same day', fromClock('2026-12-06', '01:30', '08:00')?.ms, 6.5 * H)
eq('manual: midnight bed', fromClock('2026-12-06', '00:00', '07:00')?.ms, 7 * H)
eq('manual: spring forward', fromClock('2026-03-08', '23:00', '07:00')?.ms, 7 * H)
eq('manual: fall back', fromClock('2026-11-01', '23:00', '07:00')?.ms, 9 * H)
eq('manual: bad input', fromClock('2026-12-06', '', '07:00'), null)
eq('manual: equal times', fromClock('2026-12-06', '07:00', '07:00'), null)
eq('clockOf', clockOf(ts(2026, 12, 5, 23, 5)), '23:05')

// ---- formatting
eq('fmtSleep h m', fmtSleep(7 * H + 40 * M), '7h 40m')
eq('fmtSleep whole hours', fmtSleep(8 * H), '8h')
eq('fmtSleep minutes only', fmtSleep(45 * M), '45m')
eq('fmtSleep rounds to minute', fmtSleep(7 * H + 59 * M + 50000), '8h')
eq('fmtTime pm', fmtTime(ts(2026, 12, 5, 23, 20)), '11:20pm')
eq('fmtTime am', fmtTime(ts(2026, 12, 6, 7, 0)), '7:00am')
eq('fmtTime midnight', fmtTime(ts(2026, 12, 6, 0, 5)), '12:05am')

// ---- getter used by goals
const store = { '2026-12-06': { bed: 1, wake: 2, ms: 7 * H, source: 'manual', confirmed: true }, '2026-12-05': { ms: 0 } }
eq('sleepFrom hit', sleepFrom(store, '2026-12-06'), 7 * H)
eq('sleepFrom miss', sleepFrom(store, '2026-12-01'), null)
eq('sleepFrom zero/invalid is null', sleepFrom(store, '2026-12-05'), null)
eq('sleepFrom empty store', sleepFrom(undefined, '2026-12-06'), null)
eq('sleepFor without storage is null', sleepFor('2026-12-06'), null)
globalThis.localStorage = { getItem: k => (k === 'ch.sleep' ? JSON.stringify(store) : null) }
eq('sleepFor reads the stored log', sleepFor('2026-12-06'), 7 * H)
globalThis.localStorage = { getItem: () => '{bad json' }
eq('sleepFor survives bad json', sleepFor('2026-12-06'), null)
delete globalThis.localStorage

// ---- bedtime minutes (evening negative-free scale: after midnight continues past 1440)
eq('bedMinutes 11pm', bedMinutes(ts(2026, 12, 5, 23, 0)), 1380)
eq('bedMinutes 1am counts as same night', bedMinutes(ts(2026, 12, 6, 1, 0)), 1500)

// ---- needsCheckin
eq('checkin: morning, not logged', needsCheckin({}, '2026-12-06', 8, null), true)
eq('checkin: already answered', needsCheckin(store, '2026-12-06', 8, null), false)
eq('checkin: skipped today', needsCheckin({}, '2026-12-06', 8, '2026-12-06'), false)
eq('checkin: skipped yesterday still asks today', needsCheckin({}, '2026-12-06', 8, '2026-12-05'), true)
eq('checkin: not in the small hours', needsCheckin({}, '2026-12-06', 3, null), false)
eq('checkin: not in the evening', needsCheckin({}, '2026-12-06', 19, null), false)

// ---- trends
const night = (k, bedH, bedM, hours) => {
  const [y, m, d] = k.split('-').map(Number)
  const bed = new Date(y, m - 1, d - 1, bedH, bedM).getTime() + (bedH < 12 ? 24 * H : 0)
  return [k, { bed, wake: bed + hours * H, ms: hours * H, source: 'manual', confirmed: true }]
}
const log = Object.fromEntries([
  night('2026-12-06', 23, 0, 7), night('2026-12-05', 23, 30, 6), night('2026-12-04', 22, 30, 8),
  night('2026-12-03', 23, 0, 7), night('2026-12-02', 0, 0, 6), night('2026-12-01', 23, 0, 8),
  night('2026-11-30', 23, 0, 7), night('2026-11-20', 23, 0, 9),
])
const tr = trends(log, { today: '2026-12-06', target: 8, moods: {}, focusByDay: {} })
eq('trends: 7-day average', tr.avg7, 7 * H)
eq('trends: 7-day count', tr.n7, 7)
eq('trends: 30-day average', tr.avg30, 7.25 * H)
eq('trends: sleep debt vs target over 7 days', tr.debt, 7 * H)
eq('trends: bedtime spread in minutes (std dev)', tr.spread, 26)
eq('trends: average bedtime', tr.bedAvg, 1389)
eq('trends: oversleep repays debt, never negative', trends({ '2026-12-06': { ms: 10 * H, bed: ts(2026, 12, 5, 21, 0) } }, { today: '2026-12-06', target: 8 }).debt, 0)
eq('trends: empty log', trends({}, { today: '2026-12-06', target: 8 }), { n7: 0, n30: 0, avg7: null, avg30: null, debt: 0, spread: null, bedAvg: null, mood: null, focus: null, threshold: 7 * H })
eq('trends: spread needs 3 nights', trends(Object.fromEntries([night('2026-12-06', 23, 0, 7), night('2026-12-05', 23, 0, 7)]), { today: '2026-12-06', target: 8 }).spread, null)
eq('trends: future entries ignored', trends(Object.fromEntries([night('2026-12-07', 23, 0, 7)]), { today: '2026-12-06', target: 8 }).n7, 0)
// mood/focus on the day after the night, longer (>= target-1h) vs shorter nights
const moods = { '2026-12-06': 4, '2026-12-05': 2, '2026-12-04': 5, '2026-12-03': 4, '2026-12-02': 3 }
const focusByDay = { '2026-12-06': 50, '2026-12-05': 10, '2026-12-04': 75, '2026-12-03': 50, '2026-12-02': 20 }
const tr2 = trends(log, { today: '2026-12-06', target: 8, moods, focusByDay })
eq('trends: mood after longer vs shorter nights', tr2.mood, { long: 13 / 3, short: 2.5, nLong: 3, nShort: 2 })
eq('trends: focus after longer vs shorter nights (missing day counts 0, today excluded)', tr2.focus, { long: 125 / 5, short: 15, nLong: 5, nShort: 2 })
eq('trends: mood hidden with too few nights', trends(log, { today: '2026-12-06', target: 8, moods: { '2026-12-06': 4 } }).mood, null)

console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
