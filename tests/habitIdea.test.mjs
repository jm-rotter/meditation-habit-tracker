import { ideaQueue, liveHidden, NOT_NOW_DAYS } from '../src/habitIdea.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

const DAY = 864e5, NOW = 1_800_000_000_000
eq('not now lasts a week', NOT_NOW_DAYS, 7)
eq('hidden: keeps recent, drops older than a week', liveHidden({ a: NOW - DAY, b: NOW - 8 * DAY, c: NOW - 7 * DAY + 1 }, NOW), { a: NOW - DAY, c: NOW - 7 * DAY + 1 })
eq('hidden: exactly a week ago is back', liveHidden({ a: NOW - 7 * DAY }, NOW), {})
eq('hidden: empty', liveHidden(undefined, NOW), {})

const q = ideaQueue({ infer: [{ key: 'i1' }, { key: 'i2' }], slip: { id: 'h1' }, picks: [{ key: 'read' }], ai: [{ id: 'a1' }] })
eq('queue order: inference, slip, suggestion, AI', q.map(x => `${x.src}:${x.key}`), ['infer:i1', 'infer:i2', 'slip:slip:h1', 'pick:read', 'ai:ai:a1'])
eq('queue keeps data', q[2].data, { id: 'h1' })
eq('queue empty', ideaQueue({}), [])
eq('queue without slip', ideaQueue({ picks: [{ key: 'x' }], slip: null }).map(x => x.src), ['pick'])
eq('queue only AI', ideaQueue({ ai: [{ id: 'z' }] }).map(x => x.key), ['ai:z'])

eq('queue asks the coach when it has no ideas yet', ideaQueue({ picks: [{ key: 'x' }], coach: true }).map(x => x.key), ['x', 'coach'])
eq('queue skips the coach when it already has ideas', ideaQueue({ ai: [{ id: 'z' }], coach: true }).map(x => x.key), ['ai:z'])

console.log(`${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
