// Sleep check-in pre-fill: phone estimate first, then phone wake + usual bedtime, then usual times.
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
eq('usual: median bed and wake of recent nights, placed on last night', usualNight(hist, TODAY), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15) })
eq('usual: needs two nights', usualNight({ '2026-12-05': night(5, 23, 0, 7, 0) }, TODAY), null)
eq('usual: empty store', usualNight({}, TODAY), null)
eq('usual: ignores today and later', usualNight({ ...hist, [TODAY]: night(6, 21, 0, 5, 0) }, TODAY), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15) })
const late = { '2026-12-04': { ...night(4, 23, 0, 7, 0), bed: ts(2026, 12, 4, 0, 30) }, '2026-12-05': { ...night(5, 23, 0, 7, 0), bed: ts(2026, 12, 5, 1, 30) } }
eq('usual: bedtimes after midnight stay after midnight', usualNight(late, TODAY)?.bed, ts(2026, 12, 6, 1, 0))

// ---- guessNight
const p1 = day('2026-12-05', { lastOff: ts(2026, 12, 5, 23, 20) }), d1 = day(TODAY, { firstOn: ts(2026, 12, 6, 7, 0) })
eq('guess: phone estimate wins', guessNight({ prevDay: p1, day: d1, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 40 * M, source: 'phone-approx' })
eq('guess: phone wake + usual bed when last screen-off is missing',
  guessNight({ prevDay: day('2026-12-05'), day: d1, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 0), ms: 7 * H + 45 * M, source: 'phone-approx' })
eq('guess: phone bed + usual wake when first screen-on is missing',
  guessNight({ prevDay: p1, day: day(TODAY), sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 20), wake: ts(2026, 12, 6, 7, 15), ms: 7 * H + 55 * M, source: 'phone-approx' })
eq('guess: usual times without any phone data',
  guessNight({ prevDay: null, day: null, sleep: hist, today: TODAY }), { bed: ts(2026, 12, 5, 23, 15), wake: ts(2026, 12, 6, 7, 15), ms: 8 * H, source: 'usual' })
eq('guess: a wake before 3am is not a wake', guessNight({ prevDay: null, day: day(TODAY, { firstOn: ts(2026, 12, 6, 2, 0) }), sleep: hist, today: TODAY })?.source, 'usual')
eq('guess: nothing to go on', guessNight({ prevDay: null, day: d1, sleep: {}, today: TODAY }), null)
eq('guess: implausible length is dropped', guessNight({ prevDay: day('2026-12-05', { lastOff: ts(2026, 12, 6, 5, 0) }), day: day(TODAY), sleep: hist, today: TODAY }), null)

console.log(`sleepGuess: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
