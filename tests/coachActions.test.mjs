import { classify, parseActions, stripActions, labelOf, freshEdit, ACTION_RULES } from '../src/coachActions.js'
import { habitFrom, habitParse } from '../src/habitParse.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const now = new Date(2026, 11, 6, 10, 0) // Sun 6 Dec 2026, 10:00 local
const apps = { 'com.google.android.youtube': { label: 'YouTube' }, 'com.zhiliaoapp.musically': { label: 'TikTok' } }
const one = (text, o = {}) => classify(text, { apps, now, ...o })[0]

// tasks
const call = one('call mum tomorrow 6pm')
eq('task type', call?.type, 'task')
eq('task label', call?.label, 'Add task: Call mum · Tomorrow 6:00pm')
eq('task title capitalised', call?.payload.title, 'Call mum')
eq('task due', call?.payload.due, '2026-12-07')
eq('task time', call?.payload.time, '18:00')
eq('task is a real match', call?.weak, undefined)
eq('remind me to stripped', one('remind me to call the dentist friday')?.payload.title, 'Call the dentist')
eq('remind me label', one('remind me to call the dentist friday')?.label, 'Add task: Call the dentist · Fri')
eq('i need to is a task', one('I need to pay rent')?.payload.title, 'Pay rent')
eq('i need to is sure', one('I need to pay rent')?.weak, undefined)
eq('recurring weekday task', one('take out bins every monday')?.type, 'task')
eq('recurring task label', one('take out bins every monday')?.label, 'Add task: Take out bins · Tomorrow · Every Mon')
eq('tag makes a task', one('buy milk #home')?.type, 'task')
eq('todo prefix', one('todo: book flights')?.payload.title, 'Book flights')

// goals (only when goalParse yields a non-habit rule)
const yt = one('under 1h of YouTube a day')
eq('goal type', yt?.type, 'goal')
eq('goal label', yt?.label, 'Add goal: At most 1h of YouTube a day')
eq('goal payload rule kind', yt?.payload.rule.kind, 'appLimit')
eq('goal payload text', yt?.payload.text, 'under 1h of YouTube a day')
eq('goal resolves apps', yt?.payload.rule.pkgs, ['com.google.android.youtube'])
eq('app window goal beats task time', one('no instagram before 11am')?.type, 'goal')
eq('sleep goal', one('sleep 8 hours')?.label, 'Add goal: Sleep at least 8h')
eq('less tiktok', one('less TikTok')?.label, 'Add goal: At most 30m of TikTok a day')
eq('cut down on youtube', one('cut down on YouTube')?.type, 'goal')
eq('less sugar is not a goal', one('less sugar')?.type === 'goal', false)

// habits
const med = one('meditate every morning')
eq('habit type', med?.type, 'habit')
eq('habit label', med?.label, 'Add habit: Meditate · Every day · Morning')
eq('habit name without the part of day', med?.payload.name, 'Meditate')
eq('habit part of day', med?.payload.part, 'morning')
eq('habit daily schedule', med?.payload.schedule, { type: 'daily' })
eq('habit icon', med?.payload.icon, '🧘')
eq('want to more', one('I want to read more')?.payload.name, 'Read')
eq('want to more label', one('I want to read more')?.label, 'Add habit: Read · Every day')
eq('daily', one('walk daily')?.payload.name, 'Walk')
eq('every day', one('drink water every day')?.label, 'Add habit: Drink water · Every day')
eq('every day with a time drops the time', one('stretch every day at 7am')?.payload.name, 'Stretch')
eq('the time becomes the reminder', one('stretch every day at 7am')?.payload.remind, '07:00')
eq('time in the label', one('stretch every day at 7am')?.label, 'Add habit: Stretch · Every day · 7:00am')
eq('every evening', one('journal every evening')?.label, 'Add habit: Journal · Every day · Evening')
eq('id like to more often', one("I'd like to run more often")?.payload.name, 'Run')
eq('meditation tracks itself', med?.payload.auto, 'meditate')
eq('want to: same habit as the sheet', one('I want to read 20 pages every evening')?.payload, habitFrom(habitParse('Read 20 pages every evening'), []))
eq('want to label', one('I want to read 20 pages every evening')?.label, 'Add habit: Read · Every day · 20 pages · Evening')
eq('next free colour', one('walk daily', { habits: [{ id: 'x', name: 'Yoga', color: '#7ee0c3', done: {} }] })?.payload.color, '#8ab4ff')
eq('twice a week is a habit', one('call mum twice a week')?.payload.schedule, { type: 'weekly', count: 2 })
eq('twice a week label', one('call mum twice a week')?.label, 'Add habit: Call mum · 2× a week')
eq('model habit days', parseActions('ACTION {"type":"habit","text":"gym mon wed fri 7am"}', { now })[0]?.label, 'Add habit: Gym · Mon · Wed · Fri · 7:00am')
eq('daily habit wins over recurring task', one('read every day')?.type, 'habit')

// brain dump: every line a task
const dump = classify('- call mum tomorrow 6pm\n- buy milk\n- meditate every morning', { apps, now })
eq('dump count', dump.length, 3)
eq('dump all tasks', dump.map(a => a.type), ['task', 'task', 'task'])
eq('dump titles', dump.map(a => a.payload.title), ['Call mum', 'Buy milk', 'Meditate every morning'])
eq('dump first keeps date', dump[0]?.payload.due, '2026-12-07')
eq('dump lines are sure', dump.every(a => !a.weak), true)

// fallback and garbage
const milk = one('buy milk')
eq('plain text is a weak task', [milk?.type, milk?.weak], ['task', true])
eq('plain label', milk?.label, 'Add task: Buy milk')
eq('empty', classify('', { now }), [])
eq('spaces', classify('   ', { now }), [])
eq('nullish', classify(undefined, { now }), [])
eq('punctuation only', classify('?!?', { now }), [])
eq('emoji only', classify('🙂🙂', { now }), [])
eq('question has no action', classify('Why do I keep skipping habits?', { now }), [])
eq('how question', classify('how can I focus better', { now }), [])
eq('feeling has no action', classify('I feel stressed', { now }), [])
eq('polite command', one('can you remind me to call mum tomorrow 6pm?')?.label, 'Add task: Call mum · Tomorrow 6:00pm')
eq('do-task is not a question', one('do laundry tomorrow')?.payload.title, 'Do laundry')
eq('greeting has no action', classify('hi', { now }), [])
eq('thanks has no action', classify('thanks!', { now }), [])
eq('works without apps', one('under 1h of YouTube a day', { apps: undefined })?.type, 'goal')
eq('long text capped', (one('a'.repeat(400))?.payload.title || '').length <= 140, true)

// labelOf re-derives a label from the stored payload, relative to a new day
eq('labelOf next day', labelOf(call, new Date(2026, 11, 7, 9)), 'Add task: Call mum · Today 6:00pm')
eq('labelOf habit', labelOf(med, now), 'Add habit: Meditate · Every day · Morning')
eq('labelOf goal', labelOf(yt, now), 'Add goal: At most 1h of YouTube a day')
eq('labelOf junk', labelOf(null, now), '')

// parseActions: ACTION lines in a model reply
const reply = `Sure, small steps help.
ACTION {"type":"task","text":"call mum tomorrow 6pm"}
ACTION {"type":"habit","text":"meditate every morning"}
Good luck!`
const acts = parseActions(reply, { apps, now })
eq('parse count', acts.length, 2)
eq('parse task label', acts[0]?.label, 'Add task: Call mum · Tomorrow 6:00pm')
eq('parse habit label', acts[1]?.label, 'Add habit: Meditate · Every day · Morning')
eq('parse goal', parseActions('ACTION {"type":"goal","text":"under 1h of YouTube a day"}', { apps, now })[0]?.payload.rule.kind, 'appLimit')
eq('goal that is not trackable is dropped', parseActions('ACTION {"type":"goal","text":"be happier"}', { now }), [])
eq('model type is trusted over rules', parseActions('ACTION {"type":"task","text":"meditate every morning"}', { now })[0]?.type, 'task')
eq('model habit text forced to habit', parseActions('ACTION {"type":"habit","text":"Go for a walk"}', { now })[0]?.payload.name, 'Go for a walk')
eq('malformed json ignored', parseActions('ACTION {"type":"task","text":"x"\nACTION {type:task}', { now }), [])
eq('unknown type ignored', parseActions('ACTION {"type":"email","text":"send it"}', { now }), [])
eq('missing text ignored', parseActions('ACTION {"type":"task"}', { now }), [])
eq('non-string text ignored', parseActions('ACTION {"type":"task","text":42}', { now }), [])
eq('array ignored', parseActions('ACTION ["task","x"]', { now }), [])
eq('no actions', parseActions('Just a friendly reply.', { now }), [])
eq('empty reply', parseActions('', { now }), [])
eq('nullish reply', parseActions(undefined, { now }), [])
eq('lower-case and bullet tolerated', parseActions('- action: {"type":"task","text":"buy milk"}', { now })[0]?.payload.title, 'Buy milk')
eq('title field accepted', parseActions('ACTION {"type":"task","title":"buy milk"}', { now })[0]?.payload.title, 'Buy milk')
eq('wrong script dropped', parseActions('ACTION {"type":"task","text":"打电话"}', { now }), [])
eq('duplicates dropped', parseActions('ACTION {"type":"task","text":"buy milk"}\nACTION {"type":"task","text":"Buy milk"}', { now }).length, 1)
eq('capped at 5', parseActions(Array.from({ length: 8 }, (_, i) => `ACTION {"type":"task","text":"thing ${i}"}`).join('\n'), { now }).length, 5)

// stripActions: what the person sees, never raw JSON (also mid-stream)
eq('strip action lines', stripActions(reply), 'Sure, small steps help.\nGood luck!')
eq('strip partial line while streaming', stripActions('Okay.\nACTION {"type":"ta'), 'Okay.')
eq('strip partial keyword', stripActions('Okay.\nACT'), 'Okay.')
eq('strip bullet action', stripActions('Hi\n- ACTION: {"type":"task","text":"x"}'), 'Hi')
eq('keeps normal text', stripActions('Act now, gently.'), 'Act now, gently.')
eq('strip nullish', stripActions(undefined), '')
eq('rules mention ACTION', ACTION_RULES.includes('ACTION {"type"'), true)

// edits: words that change something that exists go through parseCommand first
const data = { tasks: [{ id: 'g', title: 'Gym', done: false, today: '2026-12-06' }, { id: 'd', title: 'Dentist', done: false }, { id: 'c1', title: 'Call mum', done: false }, { id: 'c2', title: 'Call Sam', done: false }], habits: [{ id: 'm', name: 'Meditate', done: {} }], goals: [] }
const edit = one('move gym to 6pm', data)
eq('edit type', edit?.type, 'edit')
eq('edit label is the command label', edit?.label, 'Move “Gym” to today 6:00pm')
eq('edit keeps its words', edit?.text, 'move gym to 6pm')
eq('edit payload is the command', [edit?.payload?.kind, edit?.payload?.target?.id, edit?.payload?.patch?.time], ['move', 'g', '18:00'])
eq('polite edit', one('can you mark dentist done please', data)?.label, 'Mark “Dentist” done')
eq('ambiguous edit is not an edit', one('done call', data)?.type === 'edit', false)
eq('labelOf edit', labelOf(edit, now), 'Move “Gym” to today 6:00pm')
eq('no data, no edit', one('move gym to 6pm')?.type === 'edit', false)
eq('ai edit runs through parseCommand', parseActions('ACTION {"type":"edit","text":"pause meditate for 3 days"}', { now, ...data })[0]?.payload?.patch, { pausedFrom: '2026-12-06', pausedUntil: '2026-12-08' })
eq('ai edit label', parseActions('ACTION {"type":"edit","text":"done dentist"}', { now, ...data })[0]?.label, 'Mark “Dentist” done')
eq('ai edit that matches nothing is dropped', parseActions('ACTION {"type":"edit","text":"move dinner to 7pm"}', { now, ...data }), [])
eq('ai edit cannot set dates itself', parseActions('ACTION {"type":"edit","text":"done dentist","due":"2030-01-01"}', { now, ...data })[0]?.payload?.patch?.due, undefined)
// an old edit card is read again against today's data; the stored patch is never applied
const rd = { id: 'r', name: 'Reading', done: {} }
const card = one('done reading', { tasks: [], habits: [rd], goals: [] })
const wed = new Date(2026, 11, 9, 9, 0), later = { now: wed, tasks: [], habits: [{ ...rd, done: { '2026-12-06': true, '2026-12-08': true, '2026-12-09': true } }], goals: [] }
eq('stale card on an already done habit changes nothing', freshEdit(card, later), null)
eq('stale card is read again for today', freshEdit(card, { now: wed, tasks: [], habits: [rd], goals: [] })?.patch.done, { '2026-12-09': true })
eq('a deleted target changes nothing', freshEdit(edit, { now, tasks: data.tasks.filter(t => t.id !== 'g'), habits: [], goals: [] }), null)
eq('words that now point at another item change nothing', freshEdit(edit, { now, tasks: [{ id: 'x', title: 'Gym', done: false }], habits: [], goals: [] }), null)
eq('rules mention edit', ACTION_RULES.includes('"type":"edit"'), true)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
