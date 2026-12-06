import { moveOptions, movePatch, canSomeday, applyPick } from '../src/moveDay.js'
import { snoozePatch } from '../src/taskDates.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const days = today => Object.fromEntries(moveOptions(today).map(o => [o.id, o.day]))
const labels = today => moveOptions(today).map(o => o.label)

// 2026-12-06 is a Sunday. Week of Mon 7 Dec .. Sun 13 Dec.
eq('ids in order', moveOptions('2026-12-06').map(o => o.id), ['tomorrow', 'weekend', 'nextweek'])
eq('Sunday', days('2026-12-06'), { tomorrow: '2026-12-07', weekend: '2026-12-12', nextweek: '2026-12-14' }) // next Monday would be tomorrow -> a week later
eq('Sunday labels', labels('2026-12-06'), ['Tomorrow', 'This weekend', 'Next week'])
eq('Monday', days('2026-12-07'), { tomorrow: '2026-12-08', weekend: '2026-12-12', nextweek: '2026-12-14' })
eq('Wednesday', days('2026-12-09'), { tomorrow: '2026-12-10', weekend: '2026-12-12', nextweek: '2026-12-14' })
eq('Friday', days('2026-12-11'), { tomorrow: '2026-12-12', weekend: '2026-12-12', nextweek: '2026-12-14' })
eq('Saturday -> next weekend', days('2026-12-12'), { tomorrow: '2026-12-13', weekend: '2026-12-19', nextweek: '2026-12-14' })
eq('Saturday labels', labels('2026-12-12'), ['Tomorrow', 'Next weekend', 'Next week'])
eq('Friday labels', labels('2026-12-11'), ['Tomorrow', 'This weekend', 'Next week'])
// month and year boundaries
eq('month boundary (Mon 28 Sep 2026)', days('2026-09-28'), { tomorrow: '2026-09-29', weekend: '2026-10-03', nextweek: '2026-10-05' })
eq('month end Saturday (Sat 31 Oct 2026)', days('2026-10-31'), { tomorrow: '2026-11-01', weekend: '2026-11-07', nextweek: '2026-11-02' })
eq('year boundary (Thu 31 Dec 2026)', days('2026-12-31'), { tomorrow: '2027-01-01', weekend: '2027-01-02', nextweek: '2027-01-04' })
eq('leap day (Sun 28 Feb 2027 -> Mar)', days('2027-02-28'), { tomorrow: '2027-03-01', weekend: '2027-03-06', nextweek: '2027-03-08' })
// next week is always after tomorrow, weekend always a Saturday after today, for every day of a fortnight
for (let i = 0; i < 14; i++) {
  const d = new Date(2026, 11, 6 + i), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const o = days(k)
  eq(`nextweek after tomorrow ${k}`, o.nextweek > o.tomorrow, true)
  eq(`nextweek is Monday ${k}`, new Date(o.nextweek + 'T12:00').getDay(), 1)
  eq(`weekend is Saturday ${k}`, new Date(o.weekend + 'T12:00').getDay(), 6)
  const gap = Math.round((new Date(o.weekend + 'T12:00') - new Date(k + 'T12:00')) / 864e5)
  eq(`weekend 1..7 days away ${k}`, gap >= 1 && gap <= 7, true)
}

const T = '2026-12-06'
// undated, plan-only
eq('undated -> plan', movePatch({ id: 'a', title: 'x' }, '2026-12-12', T), { today: '2026-12-12' })
eq('planned today -> new plan', movePatch({ id: 'a', today: T }, '2026-12-14', T), { today: '2026-12-14' })
eq('pick today puts it on Today', movePatch({ id: 'a' }, T, T), { today: T })
// dated: due moves, plan dropped, time + repeat untouched (not in the patch)
const timed = { id: 'b', due: '2026-12-05', time: '15:30', repeat: { every: 'week', days: [6] }, today: T }
eq('overdue timed+repeat -> due moves', movePatch(timed, '2026-12-12', T), { due: '2026-12-12', today: null })
eq('due today -> tomorrow', movePatch({ id: 'b', due: T, time: '09:00' }, '2026-12-07', T), { due: '2026-12-07', today: null })
eq('due == day', movePatch({ id: 'b', due: '2026-12-12' }, '2026-12-12', T), { due: '2026-12-12', today: null })
// a later deadline stays; the task is planned earlier instead
eq('due later than day -> plan earlier, keep deadline', movePatch({ id: 'b', due: '2026-12-20' }, '2026-12-12', T), { today: '2026-12-12' })
// past days never apply: clamped to today
eq('past day clamps to today (undated)', movePatch({ id: 'a' }, '2026-12-01', T), { today: T })
eq('past day clamps to today (dated)', movePatch({ id: 'b', due: '2026-12-01' }, '2026-11-30', T), { due: T, today: null })
// Someday
eq('someday clears dates', movePatch({ id: 'c', due: '2026-12-05', time: '10:00', today: T }, null, T), { due: null, time: null, today: null })
eq('someday undated', movePatch({ id: 'c', today: T }, null, T), { due: null, time: null, today: null })
eq('someday allowed without repeat', canSomeday({ id: 'c' }), true)
eq('someday hidden for repeating', canSomeday({ id: 'd', repeat: { every: 'day' } }), false)
eq('someday on repeating is a no-op', movePatch({ id: 'd', due: T, repeat: { every: 'day' } }, null, T), {})
// month boundary on a fixed today
eq('month boundary move', movePatch({ id: 'b', due: '2026-09-30' }, days('2026-09-30').weekend, '2026-09-30'), { due: '2026-10-03', today: null })

// date input guard: partial typing (year 0002) and past dates are ignored; today and later apply
eq('pick valid', applyPick('2026-12-20', T), '2026-12-20')
eq('pick today', applyPick(T, T), T)
eq('pick past ignored', applyPick('2026-12-05', T), null)
eq('pick partial year ignored', applyPick('0002-12-20', T), null)
eq('pick empty ignored', applyPick('', T), null)
eq('pick garbage ignored', applyPick('2026-13-40', T), null)

// snoozePatch is unchanged
eq('snoozePatch unchanged', snoozePatch({ due: '2026-12-05', today: T }, T), { due: '2026-12-07', today: null })

console.log(`moveDay: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
