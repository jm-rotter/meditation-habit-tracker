import { suggestBedtime, nudgeAt, nudgeHM, fmtHM, nudgeBody, BED_ID } from '../src/bedtimeNudge.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const wakeAt = (k, h, m) => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d, h, m).getTime() }
const night = (k, h, m, confirmed = true) => ({ bed: wakeAt(k, h, m) - 8 * 3600000, wake: wakeAt(k, h, m), ms: 8 * 3600000, source: 'phone', confirmed })
const mk = (list, confirmed = true) => Object.fromEntries(list.map(([k, h, m]) => [k, night(k, h, m, confirmed)]))

eq('id', BED_ID, 4110)
eq('median wake of confirmed nights', suggestBedtime(mk([['2026-12-01', 7, 0], ['2026-12-02', 7, 5], ['2026-12-03', 8, 0]]), 8), { wake: '07:05', bed: '23:05', nights: 3, fallback: false })
eq('fewer than 3 nights falls back to 7:00', suggestBedtime(mk([['2026-12-01', 9, 0], ['2026-12-02', 9, 0]]), 8), { wake: '07:00', bed: '23:00', nights: 2, fallback: true })
eq('unconfirmed nights ignored', suggestBedtime(mk([['2026-12-01', 9, 0], ['2026-12-02', 9, 0], ['2026-12-03', 9, 0]], false), 8).fallback, true)
eq('empty / undefined store', suggestBedtime(undefined, 8), { wake: '07:00', bed: '23:00', nights: 0, fallback: true })
eq('only the last 14 nights count', suggestBedtime(mk([...Array.from({ length: 14 }, (_, i) => ['2026-12-' + String(i + 2).padStart(2, '0'), 6, 0]), ['2026-11-20', 10, 0], ['2026-11-21', 10, 0]]), 8).wake, '06:00')
eq('bedtime after midnight', suggestBedtime(mk([['2026-12-01', 7, 0], ['2026-12-02', 7, 0], ['2026-12-03', 7, 0]]), 9).bed, '22:00')
eq('bedtime wraps past midnight', suggestBedtime(mk([['2026-12-01', 5, 0], ['2026-12-02', 5, 0], ['2026-12-03', 5, 0]]), 6).bed, '23:00')
eq('late waker bed after midnight', suggestBedtime(mk([['2026-12-01', 6, 0], ['2026-12-02', 6, 0], ['2026-12-03', 6, 0]]), 7).bed, '23:00')
eq('goal 6h with 7:00 wake', suggestBedtime(undefined, 6).bed, '01:00')

eq('nudgeHM is 30 min before', nudgeHM('23:05'), { hour: 22, minute: 35 })
eq('nudgeHM across midnight', nudgeHM('00:10'), { hour: 23, minute: 40 })
const now = new Date(2026, 11, 6, 20, 0)
eq('nudgeAt later today', nudgeAt('23:05', now).getTime(), new Date(2026, 11, 6, 22, 35).getTime())
eq('nudgeAt already past rolls to tomorrow', nudgeAt('23:05', new Date(2026, 11, 6, 23, 0)).getTime(), new Date(2026, 11, 7, 22, 35).getTime())
eq('nudgeAt for bed 00:10 (nudge 23:40)', nudgeAt('00:10', now).getTime(), new Date(2026, 11, 6, 23, 40).getTime())
eq('fmtHM pm', fmtHM('23:05'), '11:05pm')
eq('fmtHM am noon', fmtHM('00:00'), '12:00am')
eq('fmtHM 12pm', fmtHM('12:30'), '12:30pm')
eq('body', nudgeBody('23:05'), 'Wind down: bed by 11:05pm')

console.log(fail ? `${fail} failed, ${pass} passed` : `${pass} passed`)
if (fail) process.exit(1)
