import { buildCatalog, itemKey, recentItems, continueProgram, toggleFav, defaultMinutes, forYou, browse, BROWSE, CATALOG } from '../src/mindPicks.js'

const TODAY = '2026-12-06'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

// --- catalog ---
const MED = [
  { id: 'basics', title: 'Mindful Breathing', category: 'Focus', durations: [3, 5, 10] },
  { id: 'scan', title: 'Body Scan', category: 'Stress', durations: [10, 15, 20] },
  { id: 'story', title: 'The Lighthouse', category: 'Stories', durations: [15, 25] },
  { id: 'calmsame', title: 'Calm Breath', category: 'Focus', durations: [5] },
]
const BR = [
  { id: 'calm', title: 'Calm Breath', durations: [1, 3, 5, 10] },
  { id: 'box', title: 'Box Breathing', durations: [1, 3, 5, 10] },
]
const SIL = { id: 'silent', title: 'Silent Timer', durations: [5, 10, 15, 20, 30, 45] }
const cat = buildCatalog(MED, BR, SIL)
eq('catalog size', cat.length, 7)
eq('catalog keys', cat.map(c => c.key), ['guided:basics', 'guided:scan', 'guided:story', 'guided:calmsame', 'breath:calm', 'breath:box', 'silent:silent'])
eq('catalog kinds', cat.map(c => c.kind), ['guided', 'guided', 'guided', 'guided', 'breath', 'breath', 'silent'])
eq('catalog keeps fields', cat[1].durations, [10, 15, 20])
eq('catalog does not mutate', MED[0].kind, undefined)
eq('catalog empty args', buildCatalog(), [])
eq('itemKey', itemKey({ kind: 'breath', id: 'box' }), 'breath:box')
eq('itemKey no kind', itemKey({ id: 'box' }), null)
eq('itemKey null', itemKey(null), null)
eq('real catalog unique keys', new Set(CATALOG.map(c => c.key)).size, CATALOG.length)
eq('real catalog has all kinds', [...new Set(CATALOG.map(c => c.kind))], ['guided', 'breath', 'silent'])

// --- recentItems ---
const s = (title, minutes, ts, kind) => ({ title, minutes, ts, ...(kind ? { kind } : {}) })
eq('recent empty', recentItems([], cat), [])
eq('recent undefined', recentItems(undefined, cat), [])
const sessions = [
  s('Mindful Breathing', 3, 100, 'guided'),
  s('Body Scan', 15, 500, 'guided'),
  s('Mindful Breathing', 10, 400, 'guided'),
  s('Gone Session', 10, 900, 'guided'),
  s('Box Breathing', 5, 300, 'breath'),
  s('Silent Timer', 20, 200, 'silent'),
  s('The Lighthouse', 25, 50, 'guided'),
]
const r = recentItems(sessions, cat)
eq('recent order + unique + max 4', r.map(x => x.key), ['guided:scan', 'guided:basics', 'breath:box', 'silent:silent'])
eq('recent remembers last minutes', r.map(x => x.lastMinutes), [15, 10, 5, 20])
eq('recent does not mutate catalog', cat[0].lastMinutes, undefined)
eq('recent custom max', recentItems(sessions, cat, 2).length, 2)
eq('recent all fit', recentItems(sessions, cat, 10).map(x => x.key), ['guided:scan', 'guided:basics', 'breath:box', 'silent:silent', 'guided:story'])
// kind disambiguates same title; kindless sessions match by title only (first in catalog)
eq('recent kind match', recentItems([s('Calm Breath', 3, 1, 'breath')], cat).map(x => x.key), ['breath:calm'])
eq('recent kind match guided', recentItems([s('Calm Breath', 5, 1, 'guided')], cat).map(x => x.key), ['guided:calmsame'])
eq('recent kindless', recentItems([s('Box Breathing', 3, 1)], cat).map(x => x.key), ['breath:box'])
eq('recent wrong kind skipped', recentItems([s('Box Breathing', 3, 1, 'guided')], cat), [])
// both kinds of a shared title are distinct items, but the same title+kind only once
eq('recent same title different kinds', recentItems([s('Calm Breath', 3, 2, 'breath'), s('Calm Breath', 5, 1, 'guided')], cat).map(x => x.key), ['breath:calm', 'guided:calmsame'])
// missing ts falls back to the order sessions were added (later = more recent)
eq('recent no ts', recentItems([s('Body Scan', 10), s('Box Breathing', 3)], cat).map(x => x.key), ['breath:box', 'guided:scan'])
eq('recent bad entries', recentItems([null, {}, s('Body Scan', 10, 1)], cat).map(x => x.key), ['guided:scan'])

// --- continueProgram ---
const PROGS = [
  { id: 'p1', title: 'Seven', days: [{}, {}, {}] },
  { id: 'p2', title: 'Sleep', days: [{}, {}] },
  { id: 'p3', title: 'Focus', days: [{}, {}, {}, {}] },
]
eq('continue none', continueProgram({}, PROGS, TODAY), null)
eq('continue undefined', continueProgram(undefined, PROGS, TODAY), null)
eq('continue one', continueProgram({ p1: { done: { 0: '2026-12-04' } } }, PROGS, TODAY), { program: PROGS[0], next: 1, last: '2026-12-04' })
eq('continue most recent wins', continueProgram({
  p1: { done: { 0: '2026-12-01', 1: '2026-12-02' } },
  p3: { done: { 0: '2026-12-05' } },
}, PROGS, TODAY)?.program.id, 'p3')
eq('continue skips finished', continueProgram({
  p2: { done: { 0: '2026-12-04', 1: '2026-12-05' } },
  p1: { done: { 0: '2026-12-01' } },
}, PROGS, TODAY)?.program.id, 'p1')
eq('continue skips done today', continueProgram({
  p1: { done: { 0: '2026-12-05', 1: TODAY } },
  p3: { done: { 0: '2026-12-02' } },
}, PROGS, TODAY)?.program.id, 'p3')
eq('continue only done today -> null', continueProgram({ p1: { done: { 0: TODAY } } }, PROGS, TODAY), null)
eq('continue gap -> first undone', continueProgram({ p3: { done: { 0: '2026-12-01', 2: '2026-12-03' } } }, PROGS, TODAY)?.next, 1)
eq('continue empty done', continueProgram({ p1: { started: 1, done: {} } }, PROGS, TODAY), null)
eq('continue unknown program', continueProgram({ zz: { done: { 0: '2026-12-01' } } }, PROGS, TODAY), null)
eq('continue tie uses started', continueProgram({
  p1: { started: 10, done: { 0: '2026-12-04' } },
  p3: { started: 20, done: { 0: '2026-12-04' } },
}, PROGS, TODAY)?.program.id, 'p3')

// --- toggleFav ---
const a = ['guided:basics']
const b = toggleFav(a, 'breath:box')
eq('fav add', b, ['guided:basics', 'breath:box'])
eq('fav immutable', a, ['guided:basics'])
eq('fav remove', toggleFav(b, 'guided:basics'), ['breath:box'])
eq('fav remove immutable', b, ['guided:basics', 'breath:box'])
eq('fav undefined list', toggleFav(undefined, 'x'), ['x'])
eq('fav dedupes on remove', toggleFav(['x', 'x'], 'x'), [])

// --- defaultMinutes ---
eq('default 2nd option', defaultMinutes({ durations: [3, 5, 10] }), 5)
eq('default single', defaultMinutes({ durations: [5] }), 5)
eq('default uses last minutes', defaultMinutes({ durations: [3, 5, 10] }, 10), 10)
eq('default ignores unknown minutes', defaultMinutes({ durations: [3, 5, 10] }, 7), 5)
eq('default ignores null', defaultMinutes({ durations: [3, 5, 10] }, null), 5)

// --- forYou: one pick for the Mind tab ---
const REAL_PROGS = [{ id: 'p1', title: 'Seven', days: [{ session: 'basics', minutes: 5 }, { session: 'basics', minutes: 7 }] }]
const fy = o => forYou({ programs: {}, sessions: [], hour: 9, list: REAL_PROGS, today: TODAY, ...o })
const started = { p1: { done: { 0: '2026-12-05' } } }
eq('for you: active program beats time-of-day pick', fy({ programs: started }), { kind: 'program', key: 'program:p1', program: REAL_PROGS[0], next: 1, minutes: 7 })
eq('for you: program at night still wins', fy({ programs: started, hour: 22 }).kind, 'program')
eq('for you: program done today -> time pick', fy({ programs: { p1: { done: { 0: TODAY } } } }).key, 'guided:morning')
eq('for you: morning pick', fy({ hour: 7 }).key, 'guided:morning')
eq('for you: 4am is morning', fy({ hour: 4 }).key, 'guided:morning')
eq('for you: midday pick', fy({ hour: 13 }).key, 'guided:focus-reset')
eq('for you: evening pick', fy({ hour: 18 }).key, 'guided:stress')
eq('for you: night pick is a sleep session', CATALOG.find(c => c.key === fy({ hour: 23 }).key).category, 'Sleep')
eq('for you: 2am is still night', fy({ hour: 2 }).kind, 'guided')
eq('for you: low mood at night leans to breathing', fy({ hour: 22, mood: 1 }).kind, 'breath')
eq('for you: skips what you just did', fy({ hour: 7, sessions: [{ title: 'Morning Clarity', kind: 'guided', minutes: 5, ts: 1 }] }).key, 'breath:coherent')
eq('for you: has minutes it offers', (x => x.durations.includes(x.minutes))(fy({ hour: 7 })), true)
eq('for you: empty catalog -> null', fy({ catalog: [] }), null)

// --- browse filters ---
const keys = (f, favs) => browse(f, CATALOG, favs).map(x => x.key)
eq('browse filters', BROWSE, ['All', 'Breathing', 'Morning', 'Focus', 'Sleep', 'Stress'])
eq('browse breathing is only breathing', [...new Set(browse('Breathing', CATALOG).map(x => x.kind))], ['breath'])
eq('browse all leaves out stories', keys('All').some(k => k.includes('story')), false)
eq('browse all has every kind', [...new Set(browse('All', CATALOG).map(x => x.kind))], ['guided', 'breath', 'silent'])
eq('browse sleep has stories', keys('Sleep').includes('guided:story-lake'), true)
eq('browse stress has anxiety', keys('Stress').includes('guided:anxiety'), true)
eq('browse focus has the timer', keys('Focus').includes('silent:silent'), true)
eq('browse morning starts with morning', keys('Morning')[0], 'guided:morning')
eq('browse unknown filter = all', keys('Nope'), keys('All'))
eq('browse favourites first and marked', browse('Breathing', CATALOG, ['breath:478']).map(x => [x.key, !!x.fav]).slice(0, 2), [['breath:478', true], ['breath:calm', false]])

console.log(`${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
