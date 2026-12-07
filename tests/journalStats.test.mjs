import { journalStreak, entriesThisMonth, onThisDay, filterEntries, entryMonths, firstLine, joinGoodThings, journalStatsLine, page } from '../src/journalStats.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
let n = 0
const e = (date, extra = {}) => ({ id: `e${++n}`, date, ts: new Date(date + 'T12:00').getTime() + n, text: '', ...extra })

// journalStreak
eq('streak empty', journalStreak([], '2026-12-06'), 0)
eq('streak today only', journalStreak([e('2026-12-06')], '2026-12-06'), 1)
const run = [e('2026-12-06'), e('2026-12-06'), e('2026-12-05'), e('2026-12-04'), e('2026-12-02')]
eq('streak counts days once', journalStreak(run, '2026-12-06'), 3)
eq('streak ends yesterday when nothing today', journalStreak([e('2026-12-05'), e('2026-12-04')], '2026-12-06'), 2)
eq('streak broken (2 days ago)', journalStreak([e('2026-12-04'), e('2026-12-03')], '2026-12-06'), 0)
eq('streak across leap day', journalStreak([e('2028-03-01'), e('2028-02-29'), e('2028-02-28')], '2028-03-01'), 3)
eq('streak across month/year', journalStreak([e('2027-01-01'), e('2026-12-31'), e('2026-12-30')], '2027-01-01'), 3)
eq('streak accepts a Date', journalStreak([e('2026-12-06')], new Date(2026, 11, 6, 22)), 1)
eq('future entries ignored', journalStreak([e('2026-12-07')], '2026-12-06'), 0)

// entriesThisMonth
const mon = [e('2026-12-01'), e('2026-12-06'), e('2026-12-06'), e('2026-11-30'), e('2025-12-06')]
eq('this month', entriesThisMonth(mon, '2026-12-06'), 3)
eq('this month empty', entriesThisMonth([], '2026-12-06'), 0)

// onThisDay
const week = e('2026-11-29', { text: 'week' })
const monthA = e('2026-11-06', { text: 'month early' })
const monthB = e('2026-11-06', { text: 'month late' })
const year = e('2025-12-06', { text: 'year' })
const noise = e('2026-11-28', { text: 'noise' })
const otd = onThisDay([year, monthA, noise, week, monthB], '2026-12-06')
eq('otd labels newest offset first, never a week ago', otd.map(o => o.label), ['A month ago', 'A year ago'])
eq('otd picks most recent entry of the day', otd.map(o => o.entry.text), ['month late', 'year'])
eq('otd only entries at least 30 days old (no repeats of the first screen)', onThisDay([week, e('2026-11-20'), e('2026-12-05')], '2026-12-06'), [])
eq('otd none', onThisDay([noise], '2026-12-06'), [])
eq('otd empty', onThisDay([], '2026-12-06'), [])
eq('otd ignores today', onThisDay([e('2026-12-06')], '2026-12-06'), [])
// month-end clamping
eq('Mar 31 -> Feb 29 (leap)', onThisDay([e('2028-02-29', { text: 'leap' })], '2028-03-31').map(o => [o.label, o.entry.text]), [['A month ago', 'leap']])
eq('Mar 31 -> Feb 28', onThisDay([e('2027-02-28', { text: 'feb' })], '2027-03-31').map(o => o.label), ['A month ago'])
eq('Mar 31 not Mar 3', onThisDay([e('2027-03-03')], '2027-03-31'), [])
eq('Jan 15 -> Dec 15 prev year', onThisDay([e('2026-12-15')], '2027-01-15').map(o => o.label), ['A month ago'])
eq('Feb 29 -> Feb 28 a year ago', onThisDay([e('2027-02-28')], '2028-02-29').map(o => o.label), ['A year ago'])
eq('a week ago is not a look-back', onThisDay([e('2028-02-29')], '2028-03-07'), [])
// sparse journal: a look-back already in the first screen of the list is not repeated
const sparse = [e('2026-12-07'), e('2026-11-20'), e('2026-11-07', { text: 'nov 7' })]
eq('otd skips a hit within the newest N', onThisDay(sparse, '2026-12-07', 8), [])
eq('otd keeps a hit past the newest N', onThisDay(sparse, '2026-12-07', 2).map(o => o.entry.text), ['nov 7'])
const busy = [...Array(8)].map((_, i) => e(`2026-12-0${i + 1}`)).concat(sparse.slice(2))
eq('otd shown when older than the first screen', onThisDay(busy, '2026-12-07', 8).map(o => o.label), ['A month ago'])

// filterEntries
const f1 = e('2026-12-03', { mood: 4, prompt: 'What went well?', text: 'Café with Zoë' })
const f2 = e('2026-12-01', { mood: 2, text: 'Tired, rainy day' })
const f3 = e('2026-11-20', { mood: 4, text: 'Long RUN by the river' })
const f4 = e('2026-11-02', { text: 'no mood here, cafe again' })
const all = [f1, f2, f3, f4]
const ids = r => r.map(x => x.id)
eq('filter none', ids(filterEntries(all, {})), ids(all))
eq('filter no opts', ids(filterEntries(all)), ids(all))
eq('filter mood', ids(filterEntries(all, { mood: 4 })), [f1.id, f3.id])
eq('filter month', ids(filterEntries(all, { month: '2026-11' })), [f3.id, f4.id])
eq('filter q case', ids(filterEntries(all, { q: 'run' })), [f3.id])
eq('filter q accents both ways', ids(filterEntries(all, { q: 'CAFÉ' })), [f1.id, f4.id])
eq('filter q accent-free query', ids(filterEntries(all, { q: 'zoe' })), [f1.id])
eq('filter q matches prompt', ids(filterEntries(all, { q: 'went well' })), [f1.id])
eq('filter q all words', ids(filterEntries(all, { q: 'cafe again' })), [f4.id])
eq('filter blank q', ids(filterEntries(all, { q: '   ' })), ids(all))
eq('filter combined', ids(filterEntries(all, { mood: 4, month: '2026-12', q: 'cafe' })), [f1.id])
eq('filter combined none', ids(filterEntries(all, { mood: 2, month: '2026-11' })), [])

// entryMonths: months that have entries, newest first, once each
eq('months', entryMonths(all), ['2026-12', '2026-11'])
eq('months unsorted input', entryMonths([e('2025-01-02'), e('2026-03-01'), e('2025-01-09')]), ['2026-03', '2025-01'])
eq('months empty', entryMonths([]), [])

// firstLine (the preview line; CSS ellipsises it)
eq('first line trimmed', firstLine('  hello  '), 'hello')
eq('first line of many', firstLine('1. one\n2. two'), '1. one')
eq('first line skips blank lines', firstLine('\n\n  \nSecond  try\nmore'), 'Second try')
eq('first line empty', firstLine(''), '')
eq('first line missing', firstLine(undefined), '')

// page: 20 at a time, then 'Show N more'
const many = Array.from({ length: 45 }, (_, i) => i)
eq('page first 20', page(many, 20).items.length, 20)
eq('page more is 20 while 20+ remain', page(many, 20).more, 20)
eq('page last step shows the rest', page(many, 40).more, 5)
eq('page all shown', page(many, 60), { items: many, more: 0 })
eq('page short list', page([1, 2], 20), { items: [1, 2], more: 0 })

// joinGoodThings
eq('good three', joinGoodThings(['Sun', 'Tea ', ' Nap']), '1. Sun\n2. Tea\n3. Nap')
eq('good drops blanks + renumbers', joinGoodThings(['', 'Tea', '  ']), '1. Tea')
eq('good all blank', joinGoodThings(['', ' ', '']), '')

// journalStatsLine
eq('line empty journal', journalStatsLine([], '2026-12-06'), null)
eq('line streak + month', journalStatsLine([e('2026-12-06'), e('2026-12-05')], '2026-12-06'), '2-day streak · 2 this month')
eq('line one entry, no streak', journalStatsLine([e('2026-12-03')], '2026-12-06'), '1 this month')
eq('line 40 days ago', journalStatsLine([e('2026-10-27'), e('2026-10-01')], '2026-12-06'), 'Last entry 40 days ago · write one today')
eq('line yesterday-old month', journalStatsLine([e('2026-11-30')], '2026-12-06'), 'Last entry 6 days ago · write one today')
eq('line streak from yesterday, month rolled over: no zero count', journalStatsLine([e('2026-11-30')], '2026-12-01'), '1-day streak')
eq('line 2 days ago singular-free', journalStatsLine([e('2026-11-29')], '2026-12-01'), 'Last entry 2 days ago · write one today')
eq('line entry today', journalStatsLine([e('2026-12-06')], '2026-12-06'), '1-day streak · 1 this month')
eq('line future-only ignored', journalStatsLine([e('2027-01-05')], '2026-12-06'), null)

console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
