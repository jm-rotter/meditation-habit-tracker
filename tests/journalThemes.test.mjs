import { themes, themeMood, entryHasTheme, moodTone, monthPrompt, themeChips, MIN_ENTRIES } from '../src/journalThemes.js'

let fail = 0
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { fail++; console.log(`FAIL ${name}\n  got  ${g}\n  want ${w}`) } }
let n = 0
const e = (date, text, mood) => ({ id: 'e' + ++n, date, ts: n, text, ...(mood ? { mood } : {}) })
const T = '2026-12-06'

eq('empty journal', themes([], T), [])
eq('empty text ignored', themes([e('2026-12-05', ''), e('2026-12-05', '   ')], T), [])
eq('non-english ignored', themes([e('2026-12-05', '今日は仕事 привет мир'), e('2026-12-05', 'été café')], T).map(x => x.word), [])

// synonyms and plurals map to one word, counted once per entry
const sample = [
  e('2026-12-05', 'My boss was annoying at the office. Work work work.', 2),
  e('2026-12-04', 'Long day at the job, tired.', 2),
  e('2026-12-03', 'Went running, felt great. Good workout.', 5),
  e('2026-12-02', 'Slept badly, so tired again.', 2),
  e('2026-12-01', 'Ran with a friend, lovely.', 4),
  e('2026-11-30', 'Dinner with mum and dad.', 4),
]
const th = themes(sample, T, { max: 50 })
eq('work counted once per entry', th.find(x => x.word === 'work')?.count, 2)
eq('work mood is the average', th.find(x => x.word === 'work')?.mood, 2)
eq('exercise from run/running/workout', th.find(x => x.word === 'exercise')?.count, 2)
eq('exercise mood', th.find(x => x.word === 'exercise')?.mood, 4.5)
eq('sleep from slept', th.find(x => x.word === 'sleep')?.count, 1)
eq('stop words never appear', th.some(x => ['the', 'was', 'with', 'felt'].includes(x.word)), false)
eq('sorted by count then word', th.map(x => x.count).every((c, i, a) => !i || a[i - 1] >= c), true)
eq('max respected', themes(sample, T, { max: 2 }).length, 2)

// window
eq('old entries excluded', themes([e('2026-10-01', 'work work')], T), [])
eq('29 days ago included', themes([e('2026-11-07', 'work')], T).length, 1)
eq('future entries excluded', themes([e('2026-12-09', 'work')], T), [])

// mood
eq('no mood -> null', themeMood([e('2026-12-05', 'work')]), null)
eq('mood ignores unmoody', themeMood([e('2026-12-05', 'a', 4), e('2026-12-05', 'b')]), 4)
eq('tone low', moodTone(2.2), 'low')
eq('tone mid', moodTone(3), 'mid')
eq('tone good', moodTone(4), 'good')
eq('tone none', moodTone(null), 'none')

// matching (synonyms too)
eq('boss matches work', entryHasTheme(e('2026-12-05', 'My boss called'), 'work'), true)
eq('plural matches', entryHasTheme(e('2026-12-05', 'Two meetings'), 'meeting'), true)
eq('no match', entryHasTheme(e('2026-12-05', 'Sunny'), 'work'), false)

// themeChips: the filter row's theme chips
eq('chips: recurring words only, top first', themeChips(sample, T).map(x => x.word), ['exercise', 'tired', 'work'])
eq('chips: none below MIN_ENTRIES recent entries', themeChips(sample.slice(0, MIN_ENTRIES - 1), T), [])
eq('chips: at most 5', themeChips(Array.from({ length: 8 }, () => e('2026-12-05', 'apple banana cherry grape lemon mango peach')), T).length, 5)
eq('chips: empty journal', themeChips([], T), [])

// prompt
const p = monthPrompt(sample)
eq('prompt has entries', p.prompt.includes('boss was annoying'), true)
eq('prompt asks 3 lines', /3 short lines/.test(p.prompt), true)
eq('min entries const', MIN_ENTRIES, 6)

if (fail) { console.log(`${fail} failed`); process.exit(1) } else console.log('journalThemes: all passed')
