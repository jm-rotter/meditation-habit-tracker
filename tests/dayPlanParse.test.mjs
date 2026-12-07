import { splitPlan, planThings, parseItem, parseDayPlan, matchTask } from '../src/dayPlanParse.js'

const now = new Date(2026, 11, 6, 8, 0) // Sun 6 Dec 2026, 08:00 local
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]))

// splitting: commas, then, and, new lines, bullets, checkboxes
const SPLIT = [
  ['gym at 7, report, groceries', ['gym at 7', 'report', 'groceries']],
  ['gym then report then lunch with Sam', ['gym', 'report', 'lunch with Sam']],
  ['email Sam, and then call mum', ['email Sam', 'call mum']],
  ['call mum and email Sam', ['call mum', 'email Sam']],
  ['buy salt and pepper', ['buy salt and pepper']],
  ['gym and groceries', ['gym', 'groceries']],
  ['- gym\n* report\n• groceries\n1. read\n2) walk', ['gym', 'report', 'groceries', 'read', 'walk']],
  ['- [ ] gym\n- [x] done already\n- [ ] read', ['gym', 'read']],
  ['gym; report;\n\n  ; read', ['gym', 'report', 'read']],
  ['Gym, gym, GYM', ['Gym']],
  ['pay 1,000 to Sam', ['pay 1,000 to Sam']],
  ['', []],
]
for (const [text, want] of SPLIT) eq('split ' + JSON.stringify(text), splitPlan(text), want)
eq('split caps at max', splitPlan(Array.from({ length: 40 }, (_, i) => 'item ' + i).join('\n'), 30).length, 30)

// one item: times, durations, parts of day, title clean-up
const ITEMS = [
  ['gym at 7', { title: 'Gym', at: '07:00', dur: null, part: null }],
  ['call mum 7:30pm', { title: 'Call mum', at: '19:30', dur: null, part: null }],
  ['standup 14:00', { title: 'Standup', at: '14:00', dur: null, part: null }],
  ['dentist at 3', { title: 'Dentist', at: '15:00', dur: null, part: null }],
  ['lunch with Sam at noon', { title: 'Lunch with Sam', at: '12:00', dur: null, part: null }],
  ['dinner at 7 in the evening', { title: 'Dinner', at: '19:00', dur: null, part: 'evening' }],
  ['read at 10 before bed', { title: 'Read', at: '22:00', dur: null, part: 'bed' }],
  ['2h on the report this morning', { title: 'Work on the report', at: null, dur: 120, part: 'morning' }],
  ['write essay for 30 min', { title: 'Write essay', at: null, dur: 30, part: null }],
  ['walk for an hour', { title: 'Walk', at: null, dur: 60, part: null }],
  ['tidy up half an hour', { title: 'Tidy up', at: null, dur: 30, part: null }],
  ['deep work 1.5h', { title: 'Deep work', at: null, dur: 90, part: null }],
  ['study 1h30', { title: 'Study', at: null, dur: 90, part: null }],
  ['meditate 10m first thing', { title: 'Meditate', at: null, dur: 10, part: 'first' }],
  ['call mum after lunch', { title: 'Call mum', at: null, dur: null, part: 'afternoon' }],
  ['groceries in the afternoon', { title: 'Groceries', at: null, dur: null, part: 'afternoon' }],
  ['read before bed', { title: 'Read', at: null, dur: null, part: 'bed' }],
  ['laundry tonight', { title: 'Laundry', at: null, dur: null, part: 'evening' }],
  ['meeting 9-11', { title: 'Meeting', at: '09:00', dur: 120, part: null }],
  ['workshop from 1 to 2:30pm', { title: 'Workshop', at: '13:00', dur: 90, part: null }],
  ['then I need to answer emails', { title: 'Answer emails', at: null, dur: null, part: null }],
  ['2 hours of reading', { title: 'Reading', at: null, dur: 120, part: null }],
  ['lunch 12-1', { title: 'Lunch', at: '12:00', dur: 60, part: null }],
  ['@9 standup', { title: 'Standup', at: '09:00', dur: null, part: null }],
]
for (const [text, want] of ITEMS) eq('item ' + JSON.stringify(text), pick(parseItem(text, now), Object.keys(want)), want)
eq('tags and priority kept', pick(parseItem('report !! #work 2h', now), ['title', 'urgent', 'tags', 'dur']), { title: 'Report', urgent: true, tags: ['work'], dur: 120 })
eq('another day keeps its date', pick(parseItem('dentist friday 3pm', now), ['title', 'due', 'at']), { title: 'Dentist', due: '2026-12-11', at: '15:00' })
eq('today word is not another day', parseItem('gym today at 7', now).due ?? null, null)

// matching existing open tasks by title
const tasks = [
  { id: 'r', title: 'Write quarterly report', done: false },
  { id: 'g', title: 'Groceries', done: false },
  { id: 'm', title: 'Call mum', done: true },
  { id: 'd', title: 'Book dentist', done: false },
]
eq('match by contained words', matchTask('the report', tasks)?.id, 'r')
eq('match exact, case-insensitive', matchTask('groceries', tasks)?.id, 'g')
eq('done tasks never match', matchTask('call mum', tasks) ?? null, null)
eq('unrelated does not match', matchTask('gym', tasks) ?? null, null)
eq('stopwords alone do not match', matchTask('the', tasks) ?? null, null)
eq('one shared word of a long title is not a match', matchTask('book', [{ id: 'b', title: 'Read the new book about habits and focus', done: false }]) ?? null, null)
eq('a short task inside a long item needs half the words', matchTask('email Sam about the new office lease', [{ id: 'e', title: 'Email', done: false }]) ?? null, null)
eq('a bare verb does not match a named thing', matchTask('read', [{ id: 'b', title: 'Read “Deep Work”', done: false }]) ?? null, null)
eq('the leading verb does not count against a match', matchTask('report', [{ id: 'r', title: 'Write quarterly report', done: false }])?.id, 'r')

const plan = parseDayPlan('gym at 7, 2h on the report this morning, call mum after lunch, groceries, read before bed', { tasks, now })
eq('full plan titles', plan.map(i => i.title), ['Gym', 'Write quarterly report', 'Call mum', 'Groceries', 'Read'])
eq('full plan task ids', plan.map(i => i.taskId ?? null), [null, 'r', null, 'g', null])
eq('full plan keys stable', plan.map(i => i.key), ['p0', 'p1', 'p2', 'p3', 'p4'])
eq('a task is matched once', parseDayPlan('groceries\nbuy groceries', { tasks, now }).map(i => i.taskId ?? null), ['g', null])
eq('lines without a title dropped', parseDayPlan('at 7, 2h, read', { tasks: [], now }).map(i => i.title), ['Read'])


// filler is stripped: each title is the thing itself
const FILLER = [
  ['I need to finish the report before lunch', { title: 'Finish the report', at: null, part: 'morning' }],
  ['maybe go for a run after work', { title: 'Go for a run', at: null, part: 'evening' }],
  ['sometime today call mum', { title: 'Call mum', at: null, part: null }],
  ['I have a dentist appointment at 3', { title: 'Dentist appointment', at: '15:00', part: null }],
  ["I'd like to read a chapter tonight", { title: 'Read a chapter', at: null, part: 'evening' }],
  ['I should water the plants', { title: 'Water the plants', at: null, part: null }],
  ['try to stretch for 10 minutes', { title: 'Stretch', at: null, part: null }],
  ['remember to take out the bins', { title: 'Take out the bins', at: null, part: null }],
  ['gotta pay rent', { title: 'Pay rent', at: null, part: null }],
  ['at some point email Sam', { title: 'Email Sam', at: null, part: null }],
  ['I want to try to go to the gym at 7', { title: 'Go to the gym', at: '07:00', part: null }],
  ['I have to call the bank, maybe', { title: 'Call the bank', at: null, part: null }],
  ['pick up the kids after school', { title: 'Pick up the kids', at: null, part: 'afternoon' }],
]
for (const [text, want] of FILLER) eq('filler ' + JSON.stringify(text), pick(parseItem(text, now), Object.keys(want)), want)
eq('till lunch is the morning, ending at 12', pick(parseItem('report till lunch', now), ['title', 'part', 'till']), { title: 'Report', part: 'morning', till: '12:00' })
eq('until 3 ends at 15:00', pick(parseItem('slides until 3', now), ['title', 'at', 'till']), { title: 'Slides', at: null, till: '15:00' })

// one sentence, several things: and, then, before/after another thing
const THINGS = [
  ['I need to finish the report before lunch and maybe run after work', ['I need to finish the report before lunch', 'maybe run after work']],
  ['finish the report and run', ['finish the report', 'run']],
  ['buy salt and pepper', ['buy salt and pepper']],
  ['meeting with Sam and Alex at 2', ['meeting with Sam and Alex at 2']],
  ['read and reply to emails', ['read and reply to emails']],
  ['take out the bins and then do the dishes', ['take out the bins', 'do the dishes']],
  ['answer emails before the meeting', ['answer emails', 'the meeting']],
  ['call mum after the gym', ['the gym', 'call mum']],
  ['call mum after I finish the report', ['I finish the report', 'call mum']],
  ['finish the report before friday', ['finish the report before friday']],
  ['pay rent before 5pm', ['pay rent before 5pm']],
  ['water the plants before it rains', ['water the plants before it rains']],
  ['read before bed', ['read before bed']],
  ['gym before work', ['gym before work']],
  ['meet Sam and Alex for lunch', ['meet Sam and Alex for lunch']],
  ['clean before the guests arrive', ['clean before the guests arrive']],
  ['answer emails before the meeting starts', ['answer emails before the meeting starts']],
  ['walk the dog after dinner', ['walk the dog after dinner']],
  // before/after a bare time is a time, not a second thing
  ['Call mum before 9', ['Call mum before 9']],
  ['Call the plumber after 5', ['Call the plumber after 5']],
  ['call mum before 9:30am', ['call mum before 9:30am']],
  ['Gym after 7 then dinner', ['Gym after 7', 'dinner']],
  // "and" a one-word activity is its own thing
  ['call mum and groceries', ['call mum', 'groceries']],
  ['finish the slides and laundry', ['finish the slides', 'laundry']],
  ['report till lunch and gym', ['report till lunch', 'gym']],
  ['email Sam at 10 and yoga', ['email Sam at 10', 'yoga']],
  ['buy bread and milk', ['buy bread and milk']],
]
for (const [text, want] of THINGS) eq('things ' + JSON.stringify(text), planThings(text), want)

const day = parseDayPlan('I have a dentist appointment at 3 and I need to pick up the kids after school, then maybe go for a run after work', { now })
eq('sentence plan', day.map(i => pick(i, ['title', 'at', 'part'])), [
  { title: 'Dentist appointment', at: '15:00', part: null },
  { title: 'Pick up the kids', at: null, part: 'afternoon' },
  { title: 'Go for a run', at: null, part: 'evening' },
])
eq('after puts the other thing first', parseDayPlan('call mum after I finish the report', { now }).map(i => i.title), ['Finish the report', 'Call mum'])
eq('one task with a bare time stays one thing', parseDayPlan('Call mum before 9', { now }).length, 1)
eq('till lunch and gym', parseDayPlan('report till lunch and gym', { now }).map(i => pick(i, ['title', 'part', 'till'])), [
  { title: 'Report', part: 'morning', till: '12:00' }, { title: 'Gym', part: null, till: null },
])
eq('before keeps a time on its thing', parseDayPlan('answer emails before the meeting at 10', { now }).map(i => [i.title, i.at ?? null]), [['Answer emails', null], ['Meeting', '10:00']])

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
