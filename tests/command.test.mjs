import { parseCommand } from '../src/command.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const now = new Date(2026, 11, 7, 10, 0) // Mon 7 Dec 2026, 10:00 local
const today = '2026-12-07'
const tasks = [
  { id: 'gym', title: 'Gym', done: false, today },
  { id: 'bag', title: 'Pack gym bag', done: false },
  { id: 'den', title: 'Dentist', done: false, due: today, time: '15:00' },
  { id: 'mum', title: 'Call mum', done: false, due: '2026-12-08' },
  { id: 'sam', title: 'Call Sam', done: false },
  { id: 'rep', title: 'Write report', done: false, due: '2026-12-10' },
  { id: 'rent', title: 'Pay rent', done: false, due: today, repeat: { every: 'month' } },
  { id: 'old', title: 'Old thing', done: true, doneAt: 1 },
  { id: 'fri', title: 'Plan trip', done: false, today: '2026-12-11' },
]
const habits = [
  { id: 'med', name: 'Meditate', done: {}, remind: '07:00' },
  { id: 'str', name: 'Stretch', done: {}, part: 'morning' },
  { id: 'wat', name: 'Drink water', done: {}, goal: { n: 8, unit: 'glasses' } },
  { id: 'nap', name: 'Nap', done: {}, pausedFrom: '2026-12-06', pausedUntil: '2026-12-12' },
  { id: 'red', name: 'Read', done: { [today]: true } },
]
const goals = [{ id: 'yt', text: 'Under 1h of YouTube a day', rule: { kind: 'appLimit' } }]
const ctx = { tasks, habits, goals, today, now }
const P = text => parseCommand(text, ctx)
const pick = c => c && { kind: c.kind, id: c.target.id, patch: c.patch, label: c.label }

// move
eq('move gym to 6pm', pick(P('move gym to 6pm')), { kind: 'move', id: 'gym', patch: { due: today, today: null, time: '18:00' }, label: 'Move “Gym” to today 6:00pm' })
eq('move toast names only the new time', P('move gym to 6pm')?.toast, 'Moved Gym to 6:00pm')
eq('target shape', P('move gym to 6pm')?.target, { type: 'task', id: 'gym', title: 'Gym' })
eq('push to a weekday moves the due date', pick(P('push call mum to friday')), { kind: 'move', id: 'mum', patch: { due: '2026-12-11', today: null }, label: 'Move “Call mum” to Fri' })
eq('a later deadline stays; the task is planned', pick(P('reschedule write report to tomorrow')), { kind: 'move', id: 'rep', patch: { today: '2026-12-08' }, label: 'Move “Write report” to tomorrow' })
eq('day and time', P('move dentist to tomorrow 9am')?.patch, { due: '2026-12-08', today: null, time: '09:00' })
eq('day and time toast', P('move dentist to tomorrow 9am')?.toast, 'Moved Dentist to tomorrow 9:00am')
eq('a passed time goes to tomorrow', P('move gym to 9am')?.label, 'Move “Gym” to tomorrow 9:00am')
eq('a bare hour is a time', P('move gym to 7')?.patch, { due: today, today: null, time: '19:00' })
eq('time only keeps a future day', P('move plan trip to 5pm')?.patch, { due: '2026-12-11', today: null, time: '17:00' })
eq('postpone with no day means tomorrow', P('postpone write report')?.patch, { today: '2026-12-08' })
eq('trailing please and question mark', P('could you mark dentist as done please?')?.target.id, 'den')
eq('case and politeness', pick(P('Please Move GYM to 6PM.')), pick(P('move gym to 6pm')))
eq('habit move sets the reminder', pick(P('move meditate to 6:30am')), { kind: 'move', id: 'med', patch: { remind: '06:30' }, label: 'Move “Meditate” to 6:30am' })
eq('habit with a part of day follows the time', P('move stretch to 8pm')?.patch, { remind: '20:00', part: 'evening' })
eq('habits do not move days', P('move meditate to tomorrow'), null)
eq('full title wins over a partial one', P('move gym to 6pm')?.target.id, 'gym')
eq('ambiguous: two call tasks', P('move call to 5pm'), null)
eq('not a time', P('move gym to the garage'), null)
eq('plain new task', P('gym 6pm'), null)
eq('unknown target is a new task', P('move couch to friday'), null)

// done
eq('done dentist', pick(P('done dentist')), { kind: 'done', id: 'den', patch: { done: true, doneAt: now.getTime() }, label: 'Mark “Dentist” done' })
eq('done toast', P('done dentist')?.toast, 'Dentist done')
eq('mark … as done', P('mark dentist as done')?.target.id, 'den')
eq('a word prefix matches', P('finished dent')?.target.id, 'den')
eq('repeating task rolls forward', [P('finished pay rent')?.patch.due, P('finished pay rent')?.patch.done], ['2027-01-07', false])
eq('habit done today', pick(P('done meditate')), { kind: 'done', id: 'med', patch: { done: { [today]: true }, at: { [today]: 600 } }, label: 'Mark “Meditate” done today' })
eq('amount habit fills up', P('did drink water')?.patch.counts, { [today]: 8 })
eq('finished tasks are not targets', P('done old thing'), null)
eq('a habit already done is not a target', P('done read'), null)
eq('ambiguous: two call tasks (done)', P('done call'), null)

// delete
eq('delete a task', pick(P('delete call sam')), { kind: 'delete', id: 'sam', patch: null, label: 'Delete “Call Sam”' })
eq('drop a goal by a word', pick(P('drop youtube')), { kind: 'delete', id: 'yt', patch: null, label: 'Delete goal “Under 1h of YouTube a day”' })
eq('delete toast', P('delete call sam')?.toast, 'Deleted Call Sam')
eq('drop off is not a target', P('drop off parcel'), null)

// rest / pause / resume
eq('rest a habit today', pick(P('rest meditate today')), { kind: 'rest', id: 'med', patch: { skip: { [today]: true } }, label: 'Rest “Meditate” today' })
eq('skip … today is rest', P('skip stretch today')?.kind, 'rest')
eq('tasks cannot rest', P('rest dentist'), null)
eq('pause for 3 days', pick(P('pause meditate for 3 days')), { kind: 'pause', id: 'med', patch: { pausedFrom: today, pausedUntil: '2026-12-09' }, label: 'Pause “Meditate” for 3 days' })
eq('pause for a week', P('pause meditate for a week')?.patch.pausedUntil, '2026-12-13')
eq('pause with no length is a week', P('pause stretch')?.patch, { pausedFrom: today, pausedUntil: '2026-12-13' })
eq('pause for two weeks', P('pause stretch for two weeks')?.patch.pausedUntil, '2026-12-20')
eq('pause toast', P('pause meditate for 3 days')?.toast, 'Paused Meditate for 3 days')
eq('pause a goal', pick(P('pause youtube')), { kind: 'pause', id: 'yt', patch: { paused: true }, label: 'Pause goal “Under 1h of YouTube a day”' })
eq('resume a paused habit', pick(P('resume nap')), { kind: 'resume', id: 'nap', patch: { pausedFrom: null, pausedUntil: null }, label: 'Resume “Nap”' })
eq('resume needs something paused', P('resume meditate'), null)

// rename
eq('rename a task', pick(P('rename call sam to Call Sam about the trip')), { kind: 'rename', id: 'sam', patch: { title: 'Call Sam about the trip' }, label: 'Rename “Call Sam” to “Call Sam about the trip”' })
eq('rename a habit', P('rename meditate to meditate 10 min')?.patch, { name: 'Meditate 10 min' })
eq('rename to nothing', P('rename gym to  '), null)

// typed text that is itself a task title adds a task (QuickAdd), it never changes the old one
const own = { ...ctx, tasks: [...tasks, { id: 'net', title: 'Cancel Netflix', done: false }, { id: 'fin', title: 'Finished reading report', done: false }, { id: 'ns', title: 'Cancel Netflix subscription', done: false }, { id: 'mh', title: 'Move house', done: false }] }
eq('a title typed again is not a delete', parseCommand('Cancel Netflix', own), null)
eq('a title typed again is not a done', parseCommand('Finished reading report', own), null)
eq('a title starting with the verb is not the target', parseCommand('cancel netflix sub', own), null)
eq('a move still finds a title that starts with move', parseCommand('move house to friday', own)?.target.id, 'mh')

// a bare hour after a day word
eq('day word then bare hour', P('move gym to tomorrow 7')?.patch, { due: '2026-12-08', today: null, time: '07:00' })
eq('weekday then bare hour (taskParse: 1-6 is pm)', P('move call mum to friday 6')?.patch, { due: '2026-12-11', today: null, time: '18:00' })

// two partial matches and no exact one is a tie
const den2 = { ...ctx, tasks: [{ id: 'c', title: 'Call the dentist', done: false }, { id: 'p', title: 'Pay dentist bill', done: false }] }
eq('two partial matches are ambiguous', parseCommand('done dentist', den2), null)
eq('one partial match is enough', parseCommand('done dentist', { ...den2, tasks: den2.tasks.slice(0, 1) })?.target.id, 'c')

// nothing
eq('empty', P(''), null)
eq('whitespace', P('   '), null)
eq('no data', parseCommand('done dentist', { today, now }), null)

console.log(`command: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
