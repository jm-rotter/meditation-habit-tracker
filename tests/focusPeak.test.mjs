import { peakWindow, peakLabel } from '../src/focusPeak.js'

let fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const TODAY = '2026-12-06'
const at = (day, hm) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, day, h, m).getTime() }
// round of `min` minutes that STARTS at hm on December `day`
const round = (day, hm, min = 25, extra = {}) => ({ id: `${day}${hm}`, date: `2026-12-${String(day).padStart(2, '0')}`, ts: at(day, hm) + min * 60000, minutes: min, completed: true, ...extra })
const days = [1, 2, 3, 4, 5, 6]

eq('empty data', peakWindow([], {}, TODAY), null)
eq('too few rounds', peakWindow(days.slice(0, 5).map(d => round(d, '09:00')), {}, TODAY), null)
eq('enough rounds but only 4 days', peakWindow([1, 1, 2, 2, 3, 3, 4, 4].map((d, i) => round(d, i % 2 ? '09:00' : '09:30')), {}, TODAY), null)

const morning = [...days.map(d => round(d, '09:00')), ...days.map(d => round(d, '10:00')), round(2, '15:00')]
eq('clear peak 9-11', peakWindow(morning, {}, TODAY), { from: '09:00', to: '11:00', mins: 300 })
eq('label', peakLabel({ from: '09:00', to: '11:00' }), '9-11am')
eq('label crossing noon', peakLabel({ from: '11:00', to: '13:00' }), '11am-1pm')
eq('label pm', peakLabel({ from: '14:00', to: '16:00' }), '2-4pm')

const tie = [...days.map(d => round(d, '09:00')), ...days.map(d => round(d, '14:00'))]
eq('tie goes to the earlier window', peakWindow(tie, {}, TODAY)?.from, '09:00')

eq('interrupted rounds do not count', peakWindow(days.map(d => round(d, '09:00', 25, { completed: false })), {}, TODAY), null)
eq('rounds older than 28 days ignored', peakWindow(days.map(d => ({ ...round(d, '09:00'), ts: at(d, '09:25') - 40 * 864e5 })), {}, TODAY), null)

// 9-10 and 14-15 equal, but heavy phone use at 9 moves the peak to the afternoon
const hourly = h => Array.from({ length: 24 }, (_, i) => (i === h ? 40 * 60000 : 0))
const phone = Object.fromEntries(days.map(d => [`2026-12-0${d}`, { hourly: hourly(9) }]))
eq('phone use in the hour lowers it', peakWindow(tie, phone, TODAY)?.from, '14:00')
eq('days without hourly data are fine', peakWindow(tie, { '2026-12-01': {} }, TODAY)?.from, '09:00')

// a round spanning hours is split by overlap: 09:45-10:10 gives 15 to hour 9 and 10 to hour 10
eq('round spanning an hour boundary', peakWindow([...days.map(d => round(d, '09:45')), ...days.map(d => round(d, '09:45'))], {}, TODAY)?.mins, 300)

if (fail) { console.log(`${fail} failed`); process.exit(1) }
console.log('focusPeak tests passed')
