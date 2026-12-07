import { aiPrompt, parseAiLines, aiItems, morningPlan } from '../src/planWords.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const now = new Date(2026, 11, 7, 8, 10) // Mon 7 Dec 2026, 08:10
const DAY = '2026-12-07'
const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k] ?? null]))
const TEXT = 'I need to finish the report before lunch and maybe go for a run after work, call mum at 6pm'

// the prompt: the words, the clock, the line format
const p = aiPrompt(TEXT, { now, day: DAY })
eq('prompt has the words', p.prompt.includes(TEXT), true)
eq('prompt has the time and day', /08:10/.test(p.prompt) && /Monday/.test(p.prompt), true)
eq('prompt asks for title | time | minutes', /title \| time \| minutes/i.test(p.prompt), true)
eq('prompt for tomorrow says so', /tomorrow/i.test(aiPrompt(TEXT, { now, day: '2026-12-08' }).prompt), true)
eq('prompt is short and calm', [p.temperature <= 0.3, p.maxChars <= 800], [true, true])

// one line per thing, each validated
const GOOD = 'Finish the report | 08:30 | 180\nGo for a run | evening | 45\nCall mum | 18:00 | 15'
eq('good reply', parseAiLines(GOOD, TEXT), [
  { title: 'Finish the report', at: '08:30', part: null, dur: 180 },
  { title: 'Go for a run', at: null, part: 'evening', dur: 45 },
  { title: 'Call mum', at: '18:00', part: null, dur: 15 },
])
eq('bullets, a preamble and "min" are fine', parseAiLines('Here is your plan:\n- Finish the report | morning | 120 min\n2. Call mum | anytime | 15', TEXT)?.map(i => [i.title, i.part, i.dur]),
  [['Finish the report', 'morning', 120], ['Call mum', null, 15]])
eq('a made-up thing is junk', parseAiLines('Finish the report | 09:00 | 120\nBuy flowers | 17:00 | 20', TEXT), null)
eq('a cut-off last line is partial', parseAiLines('Finish the report | 09:00 | 120\nGo for a run | 18:', TEXT), null)
eq('too early is junk', parseAiLines('Finish the report | 04:30 | 60', TEXT), null)
eq('too late is junk', parseAiLines('Call mum | 23:45 | 15', TEXT), null)
eq('23:30 is the latest', parseAiLines('Call mum | 23:30 | 15', TEXT)?.[0].at, '23:30')
eq('too short is junk', parseAiLines('Call mum | 18:00 | 2', TEXT), null)
eq('too long is junk', parseAiLines('Finish the report | 08:30 | 300', TEXT), null)
eq('a long title is junk', parseAiLines(`${'report '.repeat(10).trim()} | 08:30 | 60`, 'report '.repeat(12)), null)
eq('free text is junk', parseAiLines('Sure! You should finish the report first, then go for a run.', TEXT), null)
eq('empty is junk', parseAiLines('', TEXT), null)
eq('JSON is junk', parseAiLines('[{"title":"Call mum","at":"18:00"}]', TEXT), null)

// aiItems: the model's plan when it is valid and quick, else null (the rule plan stays)
const gen = reply => async () => reply
const run = async (name, reply, want, o = {}) => {
  try {
    const r = await aiItems(o.text ?? TEXT, { generate: typeof reply === 'function' ? reply : gen(reply), now, day: DAY, ...o })
    eq(name, want?.map ? r && r.map(i => pick(i, want.keys)) : r, want?.map ? want.value : want)
  }
  catch (e) { fail++; console.log(`FAIL ${name} threw ${e.message}`) }
}
const keys = ['title', 'at', 'part', 'dur']
await run('good reply becomes the plan', GOOD, { map: true, keys, value: [
  { title: 'Finish the report', at: '08:30', part: null, dur: 180 },
  { title: 'Go for a run', at: null, part: 'evening', dur: 45 },
  { title: 'Call mum', at: '18:00', part: null, dur: 15 },
] })
await run('junk falls back', 'I am a helpful assistant.', null)
await run('partial falls back', 'Finish the report | 08:30 | 180\nGo for a', null)
await run('a dropped thing falls back', 'Finish the report | 08:30 | 180\nCall mum | 18:00 | 15', null)
await run('overlapping times fall back', 'Finish the report | 08:30 | 180\nGo for a run | 17:50 | 45\nCall mum | 18:00 | 15', null)
await run('an error falls back', async () => { throw new Error('busy') }, null)
let stopped = false
await run('slow falls back', () => new Promise(r => setTimeout(() => r(GOOD), 200)), null, { timeout: 50, stop: () => { stopped = true } })
eq('slow generation is stopped', stopped, true)
await run('a time typed by you wins', 'Finish the report | 08:30 | 180\nGo for a run | evening | 45\nCall mum | 19:00 | 15', { map: true, keys: ['title', 'at'], value: [
  { title: 'Finish the report', at: '08:30' }, { title: 'Go for a run', at: null }, { title: 'Call mum', at: '18:00' },
] })
await run('a time already gone today becomes its part', 'Finish the report | 07:00 | 60\nGo for a run | evening | 45\nCall mum | 18:00 | 15', { map: true, keys: ['title', 'at', 'part'], value: [
  { title: 'Finish the report', at: null, part: 'morning' }, { title: 'Go for a run', at: null, part: 'evening' }, { title: 'Call mum', at: '18:00', part: null },
] })
await run('a part you typed wins over a model time outside it', 'Finish the report | morning | 60\nRun | 07:00 | 30', { map: true, keys: ['title', 'at', 'part'], value: [
  { title: 'Finish the report', at: null, part: 'morning' }, { title: 'Run', at: null, part: 'evening' },
] }, { text: 'finish the report before lunch and run after work', now: new Date(2026, 11, 7, 6, 0) })
await run('a model time inside your part is kept', 'Finish the report | 09:00 | 60\nRun | 18:30 | 30', { map: true, keys: ['title', 'at', 'part'], value: [
  { title: 'Finish the report', at: '09:00', part: null }, { title: 'Run', at: '18:30', part: null },
] }, { text: 'finish the report before lunch and run after work' })
await run('tags and dates carry over from your words', 'Report | morning | 60\nDentist | 15:00 | 30', { map: true, keys: ['title', 'tags', 'due', 'urgent'], value: [
  { title: 'Report', tags: ['work'], due: null, urgent: true }, { title: 'Dentist', tags: [], due: '2026-12-11', urgent: false },
] }, { text: 'report !! #work, dentist friday 3pm' })
await run('an open task is reused', 'Finish the report | 08:30 | 120\nCall mum | 18:00 | 15', { map: true, keys: ['title', 'taskId'], value: [
  { title: 'Write quarterly report', taskId: 'r' }, { title: 'Call mum', taskId: null },
] }, { text: 'finish the report, call mum at 6pm', tasks: [{ id: 'r', title: 'Write quarterly report', done: false }] })
await run('keys are distinct from rule keys', GOOD, { map: true, keys: ['key'], value: [{ key: 'a0' }, { key: 'a1' }, { key: 'a2' }] })
await run('nothing to plan, nothing asked', async () => { throw new Error('should not be called') }, null, { text: '   ' })

// the Today add field invites a whole day in the morning, while the day is still open
const at = (h, m = 0) => new Date(2026, 11, 7, h, m)
eq('morning, nothing timed', morningPlan([], at(8)), true)
eq('noon is too late', morningPlan([], at(12)), false)
eq('11:59 still counts', morningPlan([], at(11, 59)), true)
eq('a timed task today', morningPlan([{ id: 'a', title: 'Gym', due: DAY, time: '07:00', done: false }], at(8)), false)
eq('planned for today with a time', morningPlan([{ id: 'a', title: 'Gym', today: DAY, time: '18:00', done: false }], at(8)), false)
eq('untimed, done or other-day tasks do not count', morningPlan([
  { id: 'a', title: 'Read', due: DAY, done: false },
  { id: 'b', title: 'Gym', due: DAY, time: '07:00', done: true },
  { id: 'c', title: 'Dentist', due: '2026-12-08', time: '15:00', done: false },
], at(8)), true)

console.log(`\nplanWords: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
