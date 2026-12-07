import { habitParse, habitFrom, iconFor, nextColor } from '../src/habitParse.js'
import assert from 'node:assert/strict'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const P = (s, o) => habitParse(s, o)

// the acceptance examples
t('read 20 pages every evening', () => assert.deepEqual(P('Read 20 pages every evening'),
  { name: 'Read', icon: '📚', schedule: { type: 'daily' }, goal: { n: 20, unit: 'pages' }, part: 'evening' }))
t('gym mon wed fri 7am', () => assert.deepEqual(P('Gym mon wed fri 7am'),
  { name: 'Gym', icon: '🏋️', schedule: { type: 'days', days: [1, 3, 5] }, part: 'morning', remind: '07:00' }))
t('call mum twice a week', () => assert.deepEqual(P('Call mum twice a week'), { name: 'Call mum', icon: '📞', schedule: { type: 'weekly', count: 2 } }))
t('drink 8 glasses of water', () => assert.deepEqual(P('Drink 8 glasses of water'),
  { name: 'Drink water', icon: '💧', schedule: { type: 'daily' }, goal: { n: 8, unit: 'glasses' } }))
t('meditate every morning', () => assert.deepEqual(P('Meditate every morning'),
  { name: 'Meditate', icon: '🧘', schedule: { type: 'daily' }, part: 'morning', auto: 'meditate' }))
t('sleep 8 hours', () => assert.deepEqual(P('Sleep 8 hours'), { name: 'Sleep', icon: '😴', schedule: { type: 'daily' }, auto: 'sleep', autoHours: 8 }))

// names
t('a plain name stays exactly as typed', () => assert.deepEqual(P('floss teeth'), { name: 'floss teeth', icon: '🌿', schedule: { type: 'daily' } }))
t('a name with a part-of-day word keeps it', () => { const p = P('Morning pages'); assert.equal(p.name, 'Morning pages'); assert.equal(p.part, undefined) })
t('extra spaces are tidied', () => assert.equal(P('  Walk   the dog  ').name, 'Walk the dog'))
t('empty text', () => assert.deepEqual(P(''), { name: '', icon: '🌿', schedule: { type: 'daily' } }))

// schedules
t('every day is daily', () => assert.deepEqual(P('Stretch every day').schedule, { type: 'daily' }))
t('daily word is removed from the name', () => assert.equal(P('Stretch daily').name, 'Stretch'))
t('weekdays', () => assert.deepEqual(P('Study on weekdays'), { name: 'Study', icon: '📖', schedule: { type: 'days', days: [1, 2, 3, 4, 5] } }))
t('weekends', () => assert.deepEqual(P('Long run weekends').schedule, { type: 'days', days: [0, 6] }))
t('weekday list with on, commas and and', () => assert.deepEqual(P('Guitar on tue, thu and sat'), { name: 'Guitar', icon: '🎸', schedule: { type: 'days', days: [2, 4, 6] } }))
t('plural weekday after every', () => assert.deepEqual(P('Run every mondays and thursdays').schedule, { type: 'days', days: [1, 4] }))
t('one weekday needs on or every', () => { assert.deepEqual(P('Yoga every friday').schedule, { type: 'days', days: [5] }); assert.equal(P('Sun salutation').name, 'Sun salutation') })
t('all seven days is daily', () => assert.deepEqual(P('Walk mon tue wed thu fri sat sun').schedule, { type: 'daily' }))
t('n times a week', () => { assert.deepEqual(P('Run 3 times a week').schedule, { type: 'weekly', count: 3 }); assert.equal(P('Run 3 times a week').name, 'Run') })
t('3x per week and once a week', () => { assert.deepEqual(P('Swim 3x per week').schedule, { type: 'weekly', count: 3 }); assert.deepEqual(P('Clean once a week').schedule, { type: 'weekly', count: 1 }) })
t('7 times a week is daily', () => assert.deepEqual(P('Read 7 times a week').schedule, { type: 'daily' }))
t('weekly alone is once a week', () => assert.deepEqual(P('Call dad weekly'), { name: 'Call dad', icon: '📞', schedule: { type: 'weekly', count: 1 } }))

// time and part of day
t('time sets the reminder and the part', () => { const p = P('Vitamins at 1pm'); assert.equal(p.remind, '13:00'); assert.equal(p.part, 'afternoon'); assert.equal(p.name, 'Vitamins'); assert.equal(p.icon, '💊') })
t('a bare evening hour is pm', () => { const p = P('Read every evening at 9'); assert.equal(p.remind, '21:00'); assert.equal(p.part, 'evening') })
t('in the morning and at night', () => { assert.equal(P('Stretch in the morning').part, 'morning'); assert.equal(P('Journal at night').part, 'evening'); assert.equal(P('Journal at night').name, 'Journal') })

// amounts
t('a counted thing stays in the name', () => assert.deepEqual(P('Do 20 pushups'), { name: 'Do pushups', icon: '🌿', schedule: { type: 'daily' }, goal: { n: 20, unit: 'pushups' } }))
t('amounts outside 2-50 are left in the name', () => { assert.equal(P('Walk 10000 steps').goal, undefined); assert.equal(P('Walk 10000 steps').name, 'Walk 10000 steps'); assert.equal(P('Read 1 chapter').goal, undefined) })
t('minutes are not an amount', () => assert.equal(P('Read 20 minutes').goal, undefined))

// tracking
t('journal tracks itself', () => assert.equal(P('Journal every evening').auto, 'journal'))
t('sleep hours are clamped and halves kept', () => { assert.equal(P('Sleep 7.5h').autoHours, 7.5); assert.equal(P('Sleep 20 hours').autoHours, 12) })
t('sleep without hours is a plain habit', () => assert.equal(P('Sleep by 11pm').auto, undefined))

// skip: a removed chip leaves its words in the name
t('skip time', () => assert.deepEqual(P('Gym mon wed fri 7am', { skip: ['time'] }), { name: 'Gym 7am', icon: '🏋️', schedule: { type: 'days', days: [1, 3, 5] } }))
t('skip schedule', () => assert.equal(P('Call mum twice a week', { skip: ['schedule'] }).name, 'Call mum twice a week'))
t('skip goal', () => assert.deepEqual(P('Read 20 pages every evening', { skip: ['goal'] }), { name: 'Read 20 pages', icon: '📚', schedule: { type: 'daily' }, part: 'evening' }))
t('skip part', () => assert.equal(P('Meditate every morning', { skip: ['part'] }).name, 'Meditate every morning'))
t('skip auto keeps the name, drops tracking', () => { const p = P('Meditate every morning', { skip: ['auto'] }); assert.equal(p.auto, undefined); assert.equal(p.name, 'Meditate') })

// icons and colours
t('icon from a word in the name', () => { assert.equal(iconFor('Morning run'), '🏃'); assert.equal(iconFor('Evening walk'), '🚶'); assert.equal(iconFor('Brunch'), '🌿'); assert.equal(iconFor('Reading'), '📚') })
t('next colour not yet in use', () => { assert.equal(nextColor([{ color: 'a' }, { color: 'c' }], ['a', 'b', 'c']), 'b'); assert.equal(nextColor([{ color: 'a' }, { color: 'b' }], ['a', 'b']), 'a') })

// the stored habit
t('habitFrom: a part the other fields already say is not stored', () => {
  const h = habitFrom(P('Gym mon wed fri 7am'), [])
  assert.equal(h.part, null); assert.equal(h.remind, '07:00'); assert.equal(h.color, '#7ee0c3')
})
t('habitFrom: a part only the words say is stored', () => assert.equal(habitFrom(P('Meditate every morning'), []).part, 'morning'))
t('habitFrom: full shape', () => assert.deepEqual(habitFrom(P('Drink 8 glasses of water'), [{ color: '#7ee0c3' }]),
  { name: 'Drink water', icon: '💧', color: '#8ab4ff', schedule: { type: 'daily' }, goal: { n: 8, unit: 'glasses' }, remind: null, part: null, auto: null, autoHours: null }))
t('habitFrom: a long name is cut at a word, not mid-word', () => assert.equal(habitFrom(P('Practice the classical guitar with a very long name for many minutes'), []).name, 'Practice the classical guitar with a'))
t('habitFrom: first letter capitalised', () => assert.equal(habitFrom(P('floss teeth'), []).name, 'Floss teeth'))
t('a dangling by/at is dropped from the name', () => assert.equal(P('Sleep by 11pm').name, 'Sleep'))
t('every night at 12 is midnight, not noon', () => assert.equal(P('Read every night at 12').remind, '00:00'))

console.log(`${n} passed`)
