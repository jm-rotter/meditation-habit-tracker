// Sleep check-in pre-fill: phone estimate first, then phone wake + usual bedtime, then usual times;
// confident (saved without asking) only for a phone screen-off gap close to the usual night.
process.env.TZ = 'America/New_York'
const { guessNight, usualNight } = await import('../src/sleepGuess.js')

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const ts = (y, m, d, h, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
const H = 3600000, M = 60000
const day = (date, extra = {}) => ({ date, available: true, firstOn: -1, lastOff: -1, ...extra })
const night = (d, bh, bm, wh, wm) => ({ bed: ts(2026, 12, d - 1, bh, bm), wake: ts(2026, 12, d, wh, wm), ms: ts(2026, 12, d, wh, wm) - ts(2026, 12, d - 1, bh, bm), source: 'manual', confirmed: true })
const TODAY = '2026-12-06'

// ---- usual night from history
const hist = { '2026-12-03': night(3, 23, 0, 7, 0), '2026-12-04': night(4, 23, 30, 7, 30), '2026-12-05': night(5, 23, 15, 7, 15) }
eq('usual: median bed and wake of recent nights, placed on last night', usualNight(hist, TODAY), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15), nights: 3 })
eq('usual: needs two nights', usualNight({ '2026-12-05': night(5, 23, 0, 7, 0) }, TODAY), null)
eq('usual: empty store', usualNight({}, TODAY), null)
eq('usual: ignores today and later', usualNight({ ...hist, [TODAY]: night(6, 21, 0, 5, 0) }, TODAY), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15), nights: 3 })
const late = { '2026-12-04': { ...night(4, 23, 0, 7, 0), bed: ts(2026, 12, 4, 0, 30) }, '2026-12-05': { ...night(5, 23, 0, 7, 0), bed: ts(2026, 12, 5, 1, 30) } }
eq('usual: bedtimes after midnight stay after midnight', usualNight(late, TODAY)?.bed, ts(2026, 12, 6, 1, 0))

// ---- guessNight
const p1 = day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 20) }), d1 = day(TODAY, { firstOn: ts(2026, 12, 6, 7, 0) })
eq('guess: phone estimate wins', guessNight({ prevDay: p1, day: d1, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 40 * M, source: 'phone-approx', confident: false })
eq('guess: phone wake + usual bed when last screen-off is missing',
  guessNight({ prevDay: day('2026-12-05'), day: d1, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 45 * M, source: 'phone-approx', confident: false })
eq('guess: phone bed + usual wake when first screen-on is missing',
  guessNight({ prevDay: p1, day: day(TODAY), sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 15), ms: 7 * H + 55 * M, source: 'phone-approx', confident: false })
eq('guess: usual times without any phone data',
  guessNight({ prevDay: null, day: null, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15), ms: 8 * H, source: 'usual', confident: false })
eq('guess: a wake before 3am is not a wake', guessNight({ prevDay: null, day: day(TODAY, { firstOn: ts(2026, 12, 6, 2, 0) }), sleep: hist, today: TODAY })?.source, 'usual')
eq('guess: nothing to go on', guessNight({ prevDay: null, day: d1, sleep: {}, today: TODAY }), null)
eq('guess: implausible length is dropped', guessNight({ prevDay: day('2026-12-05', { lastOff: ts(2026, 12, 6, 5, 0) }), day: day(TODAY), sleep: hist, today: TODAY }), null)

// ---- confident: a phone screen-off gap of 4-12 h with bed and wake within 90 min of the usual night (3+ nights)
const nights = (n, bh, bm, wh, wm) => Object.fromEntries(Array.from({ length: n }, (_, i) => {
  const w = new Date(2026, 11, 5 - i, wh, wm), b = new Date(2026, 11, 4 - i, bh, bm)
  if (bh < 12) b.setDate(b.getDate() + 1)
  const k = `${w.getFullYear()}-${String(w.getMonth() + 1).padStart(2, '0')}-${String(w.getDate()).padStart(2, '0')}`
  return [k, { bed: b.getTime(), wake: w.getTime(), ms: w - b, source: 'manual', confirmed: true }]
}))
const usual = nights(3, 23, 0, 7, 0) // 11pm to 7am
// a screen-off gap [bed, wake]; bed before midnight is stored on the evening's day, after midnight on today's
const gap = (bed, wake, today = TODAY, prev = '2026-12-05') => {
  const before = new Date(bed).getHours() >= 12
  return { prevDay: day(prev, { screenOff: before ? [[bed, wake]] : [] }), day: day(today, { screenOff: before ? [] : [[bed, wake]] }), today }
}
const sure = (g, sleep = usual) => guessNight({ ...g, sleep })?.confident
const at5 = (h, m = 0) => ts(2026, 12, 5, h, m), at6 = (h, m = 0) => ts(2026, 12, 6, h, m)

eq('confident: phone gap on a usual night', guessNight({ ...gap(at5(23, 20), at6(6, 50)), sleep: usual }), { bed: at5(23, 20), wake: at6(6, 50), ms: 7 * H + 30 * M, source: 'phone', confident: true })
eq('confident: never with 2 nights of history', sure(gap(at5(23, 0), at6(7, 0)), nights(2, 23, 0, 7, 0)), false)
eq('confident: 3 nights of history is enough', sure(gap(at5(23, 0), at6(7, 0)), nights(3, 23, 0, 7, 0)), true)
eq('confident: never without history', sure(gap(at5(23, 0), at6(7, 0)), {}), false)
eq('confident: never from first screen-on and last screen-off',
  guessNight({ prevDay: day('2026-12-05', { lastOff: at5(23, 0) }), day: day(TODAY, { firstOn: at6(7, 0) }), sleep: usual, today: TODAY }).confident, false)
eq('confident: never from the usual night alone', guessNight({ prevDay: null, day: null, sleep: usual, today: TODAY }).confident, false)
eq('confident: bed 90 min early', sure(gap(at5(21, 30), at6(7, 0))), true)
eq('confident: bed 91 min early', sure(gap(at5(21, 29), at6(7, 0))), false)
eq('confident: bed 90 min late', sure(gap(at6(0, 30), at6(7, 0))), true)
eq('confident: bed 91 min late', sure(gap(at6(0, 31), at6(7, 0))), false)
eq('confident: wake 90 min early', sure(gap(at5(23, 0), at6(5, 30))), true)
eq('confident: wake 91 min early', sure(gap(at5(23, 0), at6(5, 29))), false)
eq('confident: wake 90 min late', sure(gap(at5(23, 0), at6(8, 30))), true)
eq('confident: wake 91 min late', sure(gap(at5(23, 0), at6(8, 31))), false)
eq('confident: unusual night is still a guess to confirm', guessNight({ ...gap(at6(2, 0), at6(9, 0)), sleep: usual }), { bed: at6(2, 0), wake: at6(9, 0), ms: 7 * H, source: 'phone', confident: false })
const short = nights(3, 0, 30, 5, 30) // 12:30am to 5:30am
eq('confident: exactly 4 h', sure(gap(at6(1, 0), at6(5, 0)), short), true)
eq('confident: under 4 h', sure(gap(at6(1, 1), at6(5, 0)), short), false)
const long = nights(3, 21, 0, 8, 0) // 9pm to 8am
eq('confident: exactly 12 h', sure(gap(at5(20, 30), at6(8, 30)), long), true)
eq('confident: over 12 h', sure(gap(at5(20, 30), at6(8, 31)), long), false)
eq('confident: usual night is the median of the last 14 nights', sure(gap(at5(23, 0), at6(7, 0)), { ...nights(14, 23, 0, 7, 0), '2026-11-01': night(1, 19, 0, 4, 0), '2026-11-02': night(2, 19, 0, 4, 0), '2026-11-03': night(3, 19, 0, 4, 0), '2026-11-04': night(4, 19, 0, 4, 0), '2026-11-05': night(5, 19, 0, 4, 0), '2026-11-06': night(6, 19, 0, 4, 0), '2026-11-07': night(7, 19, 0, 4, 0), '2026-11-08': night(8, 19, 0, 4, 0), '2026-11-09': night(9, 19, 0, 4, 0), '2026-11-10': night(10, 19, 0, 4, 0), '2026-11-11': night(11, 19, 0, 4, 0), '2026-11-12': night(12, 19, 0, 4, 0), '2026-11-13': night(13, 19, 0, 4, 0), '2026-11-14': night(14, 19, 0, 4, 0), '2026-11-15': night(15, 19, 0, 4, 0) }), true)
// fall back (Nov 1 2026, New York): 11pm to 7am on the clock is 9 real hours, still the usual night
const dst = { '2026-10-29': { bed: ts(2026, 10, 28, 23), wake: ts(2026, 10, 29, 7) }, '2026-10-30': { bed: ts(2026, 10, 29, 23), wake: ts(2026, 10, 30, 7) }, '2026-10-31': { bed: ts(2026, 10, 30, 23), wake: ts(2026, 10, 31, 7) } }
eq('confident: usual clock times across the fall-back night', sure(gap(ts(2026, 10, 31, 23), ts(2026, 11, 1, 7), '2026-11-01', '2026-10-31'), dst), true)

console.log(`sleepGuess: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
