import assert from 'node:assert/strict'
import { ruleFor, inferSuggestions, autoLabel } from '../src/habitInfer.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const TODAY = '2026-12-05'
const day = i => { const d = new Date(2026, 11, 5 - i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const M = 60000
/** phone store: `use` = { pkg: [minutes today, yesterday, ...] } */
const phoneOf = (use, apps = {}) => {
  const days = {}
  for (let i = 0; i < 14; i++) days[day(i)] = { date: day(i), available: true, apps: Object.fromEntries(Object.entries(use).filter(([, a]) => a[i] > 0).map(([p, a]) => [p, { ms: a[i] * M }])) }
  return { days, apps: { 'com.amazon.kindle': { label: 'Kindle' }, 'com.duolingo': { label: 'Duolingo' }, 'com.strava': { label: 'Strava' }, 'com.instagram.android': { label: 'Instagram' }, 'com.zhiliaoapp.musically': { label: 'TikTok' }, ...apps } }
}
const H = (name, o = {}) => ({ id: name.toLowerCase().replace(/\W/g, ''), name, done: {}, ...o })
const run = (habits, phone, o = {}) => inferSuggestions({ habits, phone, today: TODAY, ...o })

// ---- ruleFor: habit names -> what could track them ----
t('read -> reading apps', () => { assert.deepEqual(ruleFor('Read'), { kind: 'app', cat: 'reading' }); assert.deepEqual(ruleFor('Read 20 pages'), { kind: 'app', cat: 'reading' }) })
t('bread and ready are not reading', () => { assert.equal(ruleFor('Bake bread'), null); assert.equal(ruleFor('Get ready early'), null) })
t('languages and Duolingo -> language apps', () => {
  for (const s of ['Spanish', 'Practice French', 'Learn a language', 'Duolingo', 'Japanese vocab']) assert.deepEqual(ruleFor(s), { kind: 'app', cat: 'language' }, s)
})
t('run/walk/workout/gym/exercise -> fitness apps', () => {
  for (const s of ['Run', 'Morning walk', 'Workout', 'Gym', 'Exercise 30 min', 'Go running']) assert.deepEqual(ruleFor(s), { kind: 'app', cat: 'fitness' }, s)
})
t('meditate -> in-app meditation', () => { assert.deepEqual(ruleFor('Meditate'), { kind: 'meditate' }); assert.deepEqual(ruleFor('10 min meditation'), { kind: 'meditate' }) })
t('sleep 8h -> sleep with hours', () => {
  assert.deepEqual(ruleFor('Sleep 8h'), { kind: 'sleep', hours: 8 })
  assert.deepEqual(ruleFor('7.5 hours of sleep'), { kind: 'sleep', hours: 7.5 })
  assert.deepEqual(ruleFor('Sleep well'), { kind: 'sleep', hours: null })
})
t('up by 7 -> wake time', () => {
  assert.deepEqual(ruleFor('Up by 7'), { kind: 'wake', time: '07:00' })
  assert.deepEqual(ruleFor('Wake up at 6:30'), { kind: 'wake', time: '06:30' })
  assert.deepEqual(ruleFor('Wake up early'), { kind: 'wake', time: '07:00' })
})
t('no phone after 10 -> phone down from 10 pm', () => {
  assert.deepEqual(ruleFor('No phone after 10'), { kind: 'off', time: '22:00' })
  assert.deepEqual(ruleFor('Phone-free after 9:30pm'), { kind: 'off', time: '21:30' })
  assert.deepEqual(ruleFor('No screens after 22:00'), { kind: 'off', time: '22:00' })
  assert.deepEqual(ruleFor('Bed by 11'), { kind: 'off', time: '23:00' })
})
t('no phone in bed -> phone-free night', () => { assert.deepEqual(ruleFor('No phone in bed'), { kind: 'night' }); assert.deepEqual(ruleFor('Phone-free night'), { kind: 'night' }) })
t('less social/Instagram -> app limit; less phone -> screen limit', () => {
  assert.deepEqual(ruleFor('Less Instagram'), { kind: 'limit', app: 'instagram' })
  assert.deepEqual(ruleFor('Less social media'), { kind: 'limit', app: null })
  assert.deepEqual(ruleFor('Limit TikTok'), { kind: 'limit', app: 'tiktok' })
  assert.deepEqual(ruleFor('Less screen time'), { kind: 'screen' })
})
t('unknown names give null', () => { assert.equal(ruleFor('Call a friend'), null); assert.equal(ruleFor(''), null); assert.equal(ruleFor(undefined), null) })

// ---- inferSuggestions: linking existing habits ----
t('links Read to a reading app seen in usage', () => {
  const [s] = run([H('Read')], phoneOf({ 'com.amazon.kindle': [0, 15, 0, 20] }))
  assert.equal(s.habitId, 'read')
  assert.deepEqual(s.patch, { auto: 'app', autoApp: 'com.amazon.kindle', autoMin: 10 })
  assert.match(s.title, /Read/); assert.match(s.text, /Kindle/)
})
t('never suggests an app that was not seen in usage', () => assert.deepEqual(run([H('Read'), H('Spanish')], phoneOf({ 'com.instagram.android': [30, 30] })), []))
t('picks the most used app in the category', () => {
  const p = phoneOf({ 'com.amazon.kindle': [5], 'com.google.android.apps.books': [0, 40, 30] }, { 'com.google.android.apps.books': { label: 'Play Books' } })
  assert.equal(run([H('Read')], p)[0].patch.autoApp, 'com.google.android.apps.books')
})
t('no usage data offers nothing (no permission)', () => {
  assert.deepEqual(run([H('Meditate'), H('Read')], { days: {}, apps: {} }), [])
  assert.deepEqual(run([H('Meditate')], undefined), [])
  const off = phoneOf({}); for (const k in off.days) off.days[k].available = false
  assert.deepEqual(run([H('Meditate')], off), [])
})
t('meditate, sleep, wake, phone-free link without an app', () => {
  const p = phoneOf({})
  const by = Object.fromEntries(run([H('Meditate'), H('Sleep 8h'), H('Up by 7'), H('No phone after 10'), H('No phone in bed')], p).map(s => [s.habitId, s.patch]))
  assert.deepEqual(by.meditate, { auto: 'meditate' })
  assert.deepEqual(by.sleep8h, { auto: 'sleep', autoHours: 8 })
  assert.deepEqual(by.upby7, { auto: 'wake', autoTime: '07:00' })
  assert.deepEqual(by.nophoneafter10, { auto: 'off', autoTime: '22:00' })
  assert.deepEqual(by.nophoneinbed, { auto: 'night' })
})
t('sleep without hours uses the sleep target', () => assert.deepEqual(run([H('Sleep well')], phoneOf({}), { settings: { sleepTarget: 7 } })[0].patch, { auto: 'sleep', autoHours: 7 }))
t('less Instagram limits that app; less social picks the most used social app', () => {
  const p = phoneOf({ 'com.instagram.android': [20, 40], 'com.zhiliaoapp.musically': [60, 60] })
  assert.deepEqual(run([H('Less Instagram')], p)[0].patch, { auto: 'limit', autoApp: 'com.instagram.android', autoMin: 30 })
  assert.equal(run([H('Less social media')], p)[0].patch.autoApp, 'com.zhiliaoapp.musically')
})
t('less screen time sets a daily limit from recent use when none is set', () => {
  const p = phoneOf({}); for (const k in p.days) p.days[k].totalMs = 200 * M
  const [s] = run([H('Less screen time')], p)
  assert.deepEqual(s.patch, { auto: 'screen' }); assert.equal(s.setGoal, 165)
  assert.equal(run([H('Less screen time')], p, { settings: { screenGoal: 120 } })[0].setGoal, undefined)
})
t('skips habits already auto-tracked, and hidden suggestions', () => {
  const p = phoneOf({ 'com.amazon.kindle': [20] })
  assert.deepEqual(run([H('Read', { auto: 'mood' })], p), [])
  const [s] = run([H('Read')], p)
  assert.deepEqual(run([H('Read')], p, { hidden: { [s.key]: 1 } }), [])
})
t('does not link an app another habit already watches', () => {
  const p = phoneOf({ 'com.amazon.kindle': [20] })
  assert.deepEqual(run([H('Kindle', { auto: 'app', autoApp: 'com.amazon.kindle' }), H('Read')], p), [])
})

// ---- inferSuggestions: spotting new habits ----
t('spots an app used >= 5 of 7 days for >= 10 min', () => {
  const [s] = run([], phoneOf({ 'com.duolingo': [12, 15, 0, 11, 20, 10, 3] }))
  assert.equal(s.title, 'You used Duolingo 5 of 7 days. Track it?')
  assert.deepEqual(s.add, { name: 'Duolingo', icon: '🗣️', color: '#8ab4ff', auto: 'app', autoApp: 'com.duolingo', autoMin: 5, created: day(6) }) // history starts at first use
  assert.equal(s.key, 'infer:new:com.duolingo')
})
t('does not spot 4 days, short days, or unknown categories', () => {
  assert.deepEqual(run([], phoneOf({ 'com.duolingo': [12, 15, 0, 11, 20, 0, 3] })), [])
  assert.deepEqual(run([], phoneOf({ 'com.duolingo': [9, 9, 9, 9, 9, 9, 9] })), [])
  assert.deepEqual(run([], phoneOf({ 'com.instagram.android': [60, 60, 60, 60, 60, 60, 60] })), [])
  assert.deepEqual(run([], phoneOf({ 'com.whatever': [60, 60, 60, 60, 60, 60, 60] }, { 'com.whatever': { label: 'Whatever' } })), [])
})
t('a matching habit is linked instead of spotting a new one', () => {
  const l = run([H('Spanish')], phoneOf({ 'com.duolingo': [12, 15, 12, 11, 20, 10, 3] }))
  assert.equal(l.length, 1); assert.equal(l[0].habitId, 'spanish')
})
t('links come before new habits; new ones by most days', () => {
  const l = run([H('Meditate')], phoneOf({ 'com.duolingo': [12, 15, 12, 11, 20, 0, 0], 'com.strava': [30, 30, 30, 30, 30, 30, 30] }))
  assert.deepEqual(l.map(s => s.habitId || s.add.autoApp), ['meditate', 'com.strava', 'com.duolingo'])
})

// ---- autoLabel: what an auto habit watches ----
t('autoLabel says what each auto habit watches', () => {
  const apps = { 'com.amazon.kindle': { label: 'Kindle' } }
  assert.equal(autoLabel({ auto: 'app', autoApp: 'com.amazon.kindle', autoMin: 10 }, apps), 'Kindle 10m')
  assert.equal(autoLabel({ auto: 'limit', autoApp: 'com.amazon.kindle', autoMin: 30 }, apps), 'Kindle < 30m')
  assert.equal(autoLabel({ auto: 'sleep', autoHours: 7.5 }), 'Sleep 7.5h')
  assert.equal(autoLabel({ auto: 'wake', autoTime: '06:30' }), 'Up by 6:30')
  assert.equal(autoLabel({ auto: 'off', autoTime: '22:00' }), 'Phone down 10pm')
  assert.equal(autoLabel({ auto: 'meditate' }), 'Meditation')
  assert.equal(autoLabel({ auto: 'app', autoApp: 'com.x.unknown', autoMin: 5 }, {}), 'unknown 5m')
  assert.equal(autoLabel({}), '')
})
// ---- steps (feature: q-steps-auto): readings at 08:00 and 21:00, `per` = steps for today, yesterday, ... ----
const stepsOf = per => per.flatMap((v, i) => { const d = new Date(2026, 11, 5 - i); return v == null ? [] : [{ ts: d.setHours(8), total: 0 }, { ts: d.setHours(21), total: v }] })
const walker = per => ({ days: {}, apps: {}, steps: stepsOf(per) })
t('walking 5+ of the last 7 days suggests a steps habit', () => {
  const l = run([], walker([1200, 7200, 6900, 7400, 3000, 7100, 8000, 6800]))
  assert.equal(l.length, 1)
  assert.equal(l[0].title, 'You walk about 7,000 steps most days. Track it?')
  assert.equal(l[0].key, 'infer:new:steps')
  assert.deepEqual({ ...l[0].add, created: undefined }, { name: 'Walk', icon: '🚶', color: '#ffcf7a', auto: 'steps', autoSteps: 6000, created: undefined })
  assert.equal(l[0].add.created, day(7))
  assert.equal(l[0].text, 'It ticks itself on days you walk 6,000 steps.')
})
t('no steps idea under 5 walking days, with a steps habit, or once hidden', () => {
  assert.deepEqual(run([], walker([0, 7200, 6900, 7400, 3000, 7100, 4000, 2000])), [])
  assert.deepEqual(run([H('Walk', { auto: 'steps', autoSteps: 8000 })], walker([0, 7200, 6900, 7400, 6000, 7100, 8000, 6800])), [])
  assert.deepEqual(run([], walker([0, 7200, 6900, 7400, 6000, 7100, 8000, 6800]), { hidden: { 'infer:new:steps': 1 } }), [])
})
t('steps ideas work without phone usage data', () => assert.equal(run([], walker([0, 9000, 9000, 9000, 9000, 9000, 9000, 9000]))[0].add.autoSteps, 9000))
t('a manual walking habit is linked to steps, with the target from its name', () => {
  const l = run([H('Walk 10k steps'), H('Morning walk')], walker([0, 3000, 2000, 4000, null, null, null, null]))
  assert.deepEqual(l.map(s => [s.habitId, s.patch]), [['walk10ksteps', { auto: 'steps', autoSteps: 10000 }]])
  assert.equal(l[0].text, 'It ticks itself on days you walk 10,000 steps.')
})
t('a walking habit is not linked to steps without 3 days of step data', () => {
  assert.deepEqual(run([H('Walk')], walker([0, 3000, 2000])), [])
})
t('without usage access only step ideas are offered, from stale usage too', () => {
  const phone = { ...phoneOf({ 'com.strava': [20, 20, 20, 20, 20, 20, 20, 20] }), steps: stepsOf([0, 9000, 9000, 9000, 9000, 9000, 9000, 9000]) }
  assert.deepEqual(run([], phone).map(s => s.key).sort(), ['infer:new:com.strava', 'infer:new:steps'])
  assert.deepEqual(run([], phone, { access: false }).map(s => s.key), ['infer:new:steps'])
})
t('saved step days count when the readings are gone', () => {
  const stepDays = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => [day(i), 8000]))
  assert.equal(run([], { days: {}, apps: {}, steps: [], stepDays })[0].key, 'infer:new:steps')
})
t('walking the dog is not linked to steps', () => assert.deepEqual(run([H('Walk the dog')], walker([0, 3000, 2000, 4000])).map(s => s.habitId), []))
t('autoLabel for steps', () => { assert.equal(autoLabel({ auto: 'steps', autoSteps: 8000 }), '8,000 steps'); assert.equal(autoLabel({ auto: 'steps' }), '6,000 steps') })
console.log(`${n} passed`)
