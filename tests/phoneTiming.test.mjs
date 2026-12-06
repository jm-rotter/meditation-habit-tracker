import { appHourly, firstUseOf, hasTiming, longestNightGap } from '../src/phone.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const at = (date, h, m = 0) => { const [y, mo, d] = date.split('-').map(Number); return new Date(y, mo - 1, d, h, m).getTime() }
const MIN = 60000, HOUR = 60 * MIN
const hours = (o = {}) => Array.from({ length: 24 }, (_, h) => o[h] || 0)

// a day from the new native build, a day from an old build, and a day with no data
const sat = {
  date: '2026-12-05', available: true, totalMs: 3 * HOUR, firstOn: at('2026-12-05', 7, 10), lastOff: at('2026-12-05', 23, 40),
  hourly: hours({ 9: 20 * MIN, 21: 40 * MIN }),
  apps: {
    'com.instagram.android': { ms: 25 * MIN, launches: 4, firstUse: at('2026-12-05', 9, 5), hourly: hours({ 9: 15 * MIN, 21: 10 * MIN }) },
    'com.whatsapp': { ms: 40 * 1000, launches: 1, firstUse: at('2026-12-05', 21, 30) }, // under a minute: no hourly
  },
  screenOff: [[at('2026-12-05', 1, 0), at('2026-12-05', 7, 10)], [at('2026-12-05', 23, 40), at('2026-12-06', 2, 10)]],
}
const sun = {
  date: '2026-12-06', available: true, totalMs: HOUR, firstOn: at('2026-12-06', 2, 10), lastOff: at('2026-12-06', 22, 0),
  hourly: hours(),
  apps: { 'com.instagram.android': { ms: 10 * MIN, launches: 2, firstUse: -1 } },
  screenOff: [
    [at('2026-12-06', 2, 15), at('2026-12-06', 8, 45)], // 6h30, the real sleep after a 5-min wake
    [at('2026-12-06', 13, 0), at('2026-12-06', 17, 0)], // afternoon: the native side drops these, but be safe
    [at('2026-12-06', 22, 0), at('2026-12-07', 6, 30)], // belongs to the next night
  ],
}
const old = { date: '2026-12-04', available: true, totalMs: HOUR, hourly: hours(), apps: { 'com.instagram.android': { ms: 30 * MIN, launches: 3 } } }

// hasTiming: only builds that send screenOff
eq('hasTiming new', hasTiming(sat), true)
eq('hasTiming old', hasTiming(old), false)
eq('hasTiming null', hasTiming(null), false)

// firstUseOf
eq('firstUse', firstUseOf(sat, 'com.instagram.android'), at('2026-12-05', 9, 5))
eq('firstUse short app', firstUseOf(sat, 'com.whatsapp'), at('2026-12-05', 21, 30))
eq('firstUse not used', firstUseOf(sat, 'com.zhiliaoapp.musically'), null)
eq('firstUse -1', firstUseOf(sun, 'com.instagram.android'), null)
eq('firstUse old build', firstUseOf(old, 'com.instagram.android'), null)
eq('firstUse no day', firstUseOf(undefined, 'x'), null)

// appHourly
eq('hourly', appHourly(sat, 'com.instagram.android'), hours({ 9: 15 * MIN, 21: 10 * MIN }))
eq('hourly is a copy', (() => { const h = appHourly(sat, 'com.instagram.android'); h[9] = 0; return appHourly(sat, 'com.instagram.android')[9] })(), 15 * MIN)
eq('hourly under a minute', appHourly(sat, 'com.whatsapp'), null)
eq('hourly not used', appHourly(sat, 'nope'), null)
eq('hourly old build', appHourly(old, 'com.instagram.android'), null)
eq('hourly bad length', appHourly({ apps: { a: { ms: 1, hourly: [1, 2] } } }, 'a'), null)

// longestNightGap: Saturday 18:00 -> Sunday 12:00
eq('night sat->sun', longestNightGap(sat, sun), { start: at('2026-12-06', 2, 15), end: at('2026-12-06', 8, 45), ms: 6.5 * HOUR })
// Friday 18:00 -> Saturday 12:00: only Saturday's 01:00-07:10 overlaps; the 23:40 gap is after noon Saturday
eq('night fri->sat, no prev', longestNightGap(null, sat), { start: at('2026-12-05', 1, 0), end: at('2026-12-05', 7, 10), ms: 6 * HOUR + 10 * MIN })
// a gap that started the evening before is picked up from prevDay
const late = { ...sat, screenOff: [[at('2026-12-05', 22, 30), at('2026-12-06', 7, 0)]] }
eq('night from prev day', longestNightGap(late, { ...sun, screenOff: [] }), { start: at('2026-12-05', 22, 30), end: at('2026-12-06', 7, 0), ms: 8.5 * HOUR })
// only the previous day is known: the window is still that night
eq('night only prev', longestNightGap(late, null), { start: at('2026-12-05', 22, 30), end: at('2026-12-06', 7, 0), ms: 8.5 * HOUR })
// the afternoon gap never wins, even when it's the longest
eq('afternoon ignored', longestNightGap(null, { date: '2026-12-06', screenOff: [[at('2026-12-06', 12, 30), at('2026-12-06', 17, 59)], [at('2026-12-06', 3, 0), at('2026-12-06', 4, 0)]] }), { start: at('2026-12-06', 3, 0), end: at('2026-12-06', 4, 0), ms: HOUR })
// edges: touching the window boundary is not overlapping
eq('ends at 18:00 prev', longestNightGap({ date: '2026-12-05', screenOff: [[at('2026-12-05', 15, 0), at('2026-12-05', 18, 0)]] }, { date: '2026-12-06', screenOff: [] }), null)
eq('starts at 12:00', longestNightGap(null, { date: '2026-12-06', screenOff: [[at('2026-12-06', 12, 0), at('2026-12-06', 13, 0)]] }), null)
// the same gap in both days counts once; malformed entries are skipped
const dup = [at('2026-12-05', 23, 0), at('2026-12-06', 6, 0)]
eq('dedupe + junk', longestNightGap({ date: '2026-12-05', screenOff: [dup, [5], 'x', [9, 3]] }, { date: '2026-12-06', screenOff: [dup] }), { start: dup[0], end: dup[1], ms: 7 * HOUR })
// old builds / no data
eq('night old builds', longestNightGap(old, { ...old, date: '2026-12-05' }), null)
eq('night nothing', longestNightGap(null, null), null)
eq('night empty', longestNightGap({ date: '2026-12-05', screenOff: [] }, { date: '2026-12-06', screenOff: [] }), null)
// bridge option: brief wakes inside the night join the gaps around them
eq('bridge 10 min', longestNightGap(sat, sun, { bridge: 10 * MIN }), { start: at('2026-12-05', 23, 40), end: at('2026-12-06', 8, 45), ms: 9 * HOUR + 5 * MIN })
eq('bridge too short', longestNightGap(sat, sun, { bridge: 4 * MIN }), { start: at('2026-12-06', 2, 15), end: at('2026-12-06', 8, 45), ms: 6.5 * HOUR })

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
