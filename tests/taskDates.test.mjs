import { nextDue, firstOccurrence, rollForward, repeatLabel, keyOf } from '../src/taskDates.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const TODAY = '2026-12-06' // Sunday
const nd = (r, due, today = TODAY) => nextDue(r, due, today)
/** the next `count` due dates, completing the task on its due date each time */
const chain = (r, due, count) => { const out = []; for (let i = 0; i < count; i++) { due = nextDue(r, due, due); out.push(due) } return out }

// intervals (acceptance)
eq('every 3 days', nd({ every: 'day', n: 3 }, '2026-12-06'), '2026-12-09')
eq('every 2 weeks on Mon', nd({ every: 'week', n: 2, days: [1] }, '2026-12-07'), '2026-12-21')
eq('every 2 weeks on Mon, Thu: Thu same week', nd({ every: 'week', n: 2, days: [1, 4] }, '2026-12-07'), '2026-12-10')
eq('every 2 weeks on Mon, Thu: then Mon in 2 weeks', nd({ every: 'week', n: 2, days: [1, 4] }, '2026-12-10', '2026-12-10'), '2026-12-21')
eq('every 2 weeks on Mon, Thu chain', chain({ every: 'week', n: 2, days: [1, 4] }, '2026-12-07', 4), ['2026-12-10', '2026-12-21', '2026-12-24', '2027-01-04'])
eq('every 2 weeks on Sun (week ends on Sunday)', chain({ every: 'week', n: 2, days: [0] }, '2026-12-06', 2), ['2026-12-20', '2027-01-03'])
eq('every 2 weeks on Sat, Sun', chain({ every: 'week', n: 2, days: [6, 0] }, '2026-12-05', 3), ['2026-12-06', '2026-12-19', '2026-12-20'])
eq('every 2 weeks, no days', nd({ every: 'week', n: 2 }, '2026-12-07'), '2026-12-21')
eq('every 2 months from 31 Jan', nd({ every: 'month', n: 2 }, '2026-01-31', '2026-01-31'), '2026-03-31')
eq('every 3 months from 30 Nov', nd({ every: 'month', n: 3 }, '2026-11-30', '2026-11-30'), '2027-02-28')
eq('every 2 months chain keeps going', chain({ every: 'month', n: 2 }, '2026-12-15', 3), ['2027-02-15', '2027-04-15', '2027-06-15'])
eq('yearly from 29 Feb', nd({ every: 'year' }, '2028-02-29', '2028-02-29'), '2029-02-28')
eq('yearly', nd({ every: 'year' }, '2026-12-25'), '2027-12-25')
eq('yearly birthday in the past rolls to next year', nd({ every: 'year' }, '2025-03-14'), '2027-03-14')
eq('every 2 years', nd({ every: 'year', n: 2 }, '2028-02-29', '2028-02-29'), '2030-02-28')
eq('label 2 years', repeatLabel({ every: 'year', n: 2 }), 'Every 2 years')
eq('every 12 months', nd({ every: 'month', n: 12 }, '2026-12-06'), '2027-12-06')

// overdue rolls past today, in steps of the interval
eq('overdue every 3 days lands after today', nd({ every: 'day', n: 3 }, '2026-11-30'), '2026-12-09')
eq('overdue every 2 weeks on Mon', nd({ every: 'week', n: 2, days: [1] }, '2026-11-23'), '2026-12-07')
eq('overdue every 2 weeks on Mon, long ago', nd({ every: 'week', n: 2, days: [1] }, '2026-10-26'), '2026-12-07')
eq('overdue every 2 months', nd({ every: 'month', n: 2 }, '2026-08-06'), '2027-02-06')
eq('no due date: from today', nd({ every: 'day', n: 3 }, null), '2026-12-09')

// n is forgiving: missing, 1, 0, junk all mean 1
for (const n of [undefined, 1, 0, -2, 'x', null]) eq(`n=${n} daily`, nd({ every: 'day', n }, '2026-12-06'), '2026-12-07')
eq('weekday ignores n', nd({ every: 'weekday', n: 3 }, '2026-12-04', '2026-12-04'), '2026-12-07')

// a repeat without n behaves exactly as before (the old step, copied here as the reference)
const pd = (k, n) => { const [y, m, d] = k.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n)) }
const wd = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getDay() }
const oldWeek = (days, k) => { let n = pd(k, 1); for (let i = 0; i < 7 && !days.includes(wd(n)); i++) n = pd(n, 1); return n }
const DAY_SETS = [[1], [0], [6], [1, 4], [1, 3, 5], [0, 6], [2, 5], [0, 1, 2, 3, 4, 5, 6]]
let same = true
for (const days of DAY_SETS) for (let i = 0; i < 21; i++) {
  const k = pd('2026-11-30', i)
  for (const r of [{ every: 'week', days }, { every: 'week', n: 1, days }]) if (nextDue(r, k, k) !== oldWeek(days, k)) { same = false; console.log('differs', JSON.stringify(r), k) }
}
eq('weekly with days, n=1 or missing: same as the old rule', same, true)
eq('old daily', nd({ every: 'day' }, '2026-12-06'), '2026-12-07')
eq('old weekly no days', nd({ every: 'week' }, '2026-12-06'), '2026-12-13')
eq('old monthly', nd({ every: 'month' }, '2026-01-31', '2026-01-31'), '2026-02-28')
eq('old weekdays', nd({ every: 'weekday' }, '2026-12-04', '2026-12-04'), '2026-12-07')

// firstOccurrence
eq('first: every 3 days starts today', firstOccurrence({ every: 'day', n: 3 }, TODAY), TODAY)
eq('first: every 2 weeks on Thu', firstOccurrence({ every: 'week', n: 2, days: [4] }, TODAY), '2026-12-10')
eq('first: every 2 weeks on Sun', firstOccurrence({ every: 'week', n: 2, days: [0] }, TODAY), TODAY)
eq('first: yearly starts today', firstOccurrence({ every: 'year' }, TODAY), TODAY)

// rollForward keeps n and moves by the interval
const now = new Date(2026, 11, 7, 9).getTime()
const r = rollForward({ id: 'b', title: 'Bins', due: '2026-12-07', repeat: { every: 'week', n: 2, days: [1] }, done: false }, now)
eq('roll every 2 weeks', [r.due, r.repeat, r.done], ['2026-12-21', { every: 'week', n: 2, days: [1] }, false])

// labels
eq('label 3 days', repeatLabel({ every: 'day', n: 3 }), 'Every 3 days')
eq('label 2 weeks Mon', repeatLabel({ every: 'week', n: 2, days: [1] }), 'Every 2 weeks on Mon')
eq('label 2 weeks Mon Thu', repeatLabel({ every: 'week', n: 2, days: [4, 1] }), 'Every 2 weeks on Mon, Thu')
eq('label 2 weeks Sun sorts last', repeatLabel({ every: 'week', n: 2, days: [0, 3] }), 'Every 2 weeks on Wed, Sun')
eq('label 2 weeks no days', repeatLabel({ every: 'week', n: 2 }), 'Every 2 weeks')
eq('label 2 months', repeatLabel({ every: 'month', n: 2 }), 'Every 2 months')
eq('label yearly', repeatLabel({ every: 'year' }), 'Yearly')
eq('label daily', repeatLabel({ every: 'day' }), 'Daily')
eq('label daily n=1', repeatLabel({ every: 'day', n: 1 }), 'Daily')
eq('label weekly', repeatLabel({ every: 'week' }), 'Weekly')
eq('label monthly', repeatLabel({ every: 'month' }), 'Monthly')
eq('label weekdays', repeatLabel({ every: 'weekday', n: 2 }), 'Weekdays')
eq('label every mon wed', repeatLabel({ every: 'week', days: [3, 1] }), 'Every Mon, Wed')
eq('label all 7 days', repeatLabel({ every: 'week', days: [0, 1, 2, 3, 4, 5, 6] }), 'Daily')
eq('label none', repeatLabel(null), '')

console.log(`taskDates: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
