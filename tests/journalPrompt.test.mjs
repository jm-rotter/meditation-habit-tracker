import assert from 'node:assert/strict'
import { journalPrompt, PROMPT_COUNT, prependPrompt } from '../src/journalPrompt.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const base = { date: '2026-12-06', mood: null, habitsDone: 0, habitsDue: 0, focusMinutes: 0 }
const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`)
const set = o => new Set(days.map(date => journalPrompt({ ...base, ...o, date })))

t('about 20 templates exist', () => assert.ok(PROMPT_COUNT >= 18 && PROMPT_COUNT <= 24))
t('stable for same input', () => assert.equal(journalPrompt(base), journalPrompt({ ...base })))
t('varies across days', () => assert.ok(set({}).size >= 3))
t('low, neutral and good moods never share a prompt', () => {
  const [lo, mid, hi] = [1, 3, 5].map(mood => set({ mood }))
  for (const [a, b] of [[lo, mid], [lo, hi], [mid, hi]]) for (const p of a) assert.ok(!b.has(p), p)
})
t('moods 2 and 4 follow low and good', () => { assert.deepEqual(set({ mood: 2 }), set({ mood: 1 })); assert.deepEqual(set({ mood: 4 }), set({ mood: 5 })) })
t('habits done vs not done differ (neutral mood)', () => {
  const done = set({ habitsDue: 3, habitsDone: 3 }), none = set({ habitsDue: 3, habitsDone: 0 })
  for (const p of done) assert.ok(!none.has(p), p)
})
t('no data day gives generic prompts, same as no habits due', () => {
  assert.deepEqual(set({}), set({ habitsDue: 0, habitsDone: 0, focusMinutes: 0 }))
  for (const p of set({})) assert.ok(typeof p === 'string' && p.length > 10)
})
t('focus time picks a focus prompt', () => {
  const f = set({ focusMinutes: 50 }), g = set({})
  for (const p of f) assert.ok(!g.has(p), p)
})
t('bad input does not throw', () => assert.ok(journalPrompt({})))
t('prependPrompt puts prompt first, keeps existing text', () => {
  assert.equal(prependPrompt('', 'Q?'), 'Q?\n\n')
  assert.equal(prependPrompt('hi', 'Q?'), 'Q?\n\nhi')
})
console.log(`${n} tests passed`)
