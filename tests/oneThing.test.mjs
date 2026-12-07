import assert from 'node:assert/strict'
import { oneThingOrder, pickOneThing, oneLine, ideaCardPicks } from '../src/oneThing.js'

import { learnModel, suggestHabits } from '../src/suggest.js'
import { addDays, dayKey } from '../src/store.js'

let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const idea = (key, size = 'normal', personal = false, why = 'Because.') => ({ key, size, personal, why, name: key })

t('oneLine keeps only the first sentence', () => {
  assert.equal(oneLine('You average 4h a day. This sets a limit.'), 'You average 4h a day.')
  assert.equal(oneLine('No full stop here'), 'No full stop here')
  assert.equal(oneLine(''), '')
})
t('nothing to suggest returns null', () => {
  assert.equal(pickOneThing({ ideas: [], rate: 0.5 }), null)
  assert.equal(pickOneThing({ ideas: null, rate: null }), null)
})
t('keeps the recommender order when the week went well', () => {
  const ids = oneThingOrder({ ideas: [idea('a'), idea('b', 'tiny'), idea('c')], rate: 0.8 }).map(x => x.key)
  assert.deepEqual(ids, ['a', 'b', 'c'])
})
t('a rough week puts tiny ideas first, order kept inside each group', () => {
  const ids = oneThingOrder({ ideas: [idea('a'), idea('b', 'tiny'), idea('c', 'stretch'), idea('d', 'tiny')], rate: 0.3 }).map(x => x.key)
  assert.deepEqual(ids, ['b', 'd', 'a', 'c'])
})
t('a rough week never leads with a stretch habit', () => {
  assert.equal(pickOneThing({ ideas: [idea('s', 'stretch'), idea('n')], rate: 0.2 }).idea.key, 'n')
})
t('personal ideas beat generic ones of the same group', () => {
  assert.equal(pickOneThing({ ideas: [idea('g'), idea('p', 'normal', true)], rate: 0.7 }).idea.key, 'p')
})
t('skip walks through the list and wraps', () => {
  const ideas = [idea('a'), idea('b'), idea('c')]
  assert.equal(pickOneThing({ ideas, rate: 0.7, skip: 1 }).idea.key, 'b')
  assert.equal(pickOneThing({ ideas, rate: 0.7, skip: 3 }).idea.key, 'a')
})
t('reason is one line and says how many are left', () => {
  const r = pickOneThing({ ideas: [idea('a', 'normal', true, 'First bit. Second bit.'), idea('b')], rate: 0.7 })
  assert.equal(r.reason, 'First bit.')
  assert.equal(r.more, true)
  assert.equal(pickOneThing({ ideas: [idea('a')], rate: 0.7 }).more, false)
})

t('never offers the idea the Habits Idea card shows, whatever the skip', () => {
  const ideas = [idea('a'), idea('b'), idea('c')]
  for (let skip = 0; skip < 6; skip++) assert.notEqual(pickOneThing({ ideas, rate: 0.7, skip, shown: 'a' }).idea.key, 'a')
  assert.equal(pickOneThing({ ideas: [idea('a'), idea('b')], rate: 0.7, shown: 'a' }).more, false)
})
t('when the Idea card shows the only idea, there is nothing to suggest', () => {
  assert.equal(pickOneThing({ ideas: [idea('a')], rate: 0.7, shown: 'a' }), null)
})
const D = { habits: [], habitDone: () => false, sessions: [], moods: {}, moodTags: {}, tasks: [], focus: [], journal: [], time: [], settings: {}, suggest: {} }
t("ideaCardPicks: the Idea card's three picks, top first, same ranking as suggestHabits for the day", () => {
  const today = '2026-12-07'
  const picks = ideaCardPicks(D, null, today)
  assert.equal(picks.length, 3)
  assert.deepEqual(picks.map(p => p.key), suggestHabits({ ...D, A: null, seed: today, learn: { hidden: {} } }).slice(0, 3).map(p => p.key))
})
t("ideaCardPicks: an idea put off with Not now this week is skipped, an older one is back", () => {
  const today = '2026-12-07', top = ideaCardPicks(D, null, today)[0].key
  assert.notEqual(ideaCardPicks({ ...D, suggest: { hidden: { [top]: Date.now() - 864e5 } } }, null, today)[0].key, top)
  assert.equal(ideaCardPicks({ ...D, suggest: { hidden: { [top]: Date.now() - 8 * 864e5 } } }, null, today)[0].key, top)
})

// suggest.js: the keep rate counts only days a habit was due
const past = Array.from({ length: 14 }, (_, i) => dayKey(addDays(new Date(), -(i + 1))))
t('keep rate ignores days a habit is not scheduled', () => {
  const days = [1, 3, 5] // Mon, Wed, Fri
  const h = { id: 'm', name: 'Gym', created: '2020-01-01', schedule: { type: 'days', days } }
  const dueDays = past.filter(k => new Date(k + 'T12:00:00').getDay() % 2 === 1 && new Date(k + 'T12:00:00').getDay() < 6)
  const m = learnModel({ habits: [h], habitDone: (_, k) => dueDays.includes(k) })
  assert.equal(m.kept[0].rate, 1)
  assert.equal(m.kept[0].days, dueDays.length)
})
t('keep rate for a weekly-count habit measures against its target', () => {
  const h = { id: 'w', name: 'Run', created: '2020-01-01', schedule: { type: 'weekly', count: 2 } }
  const m = learnModel({ habits: [h], habitDone: (_, k) => past.slice(0, 7).includes(k) && past.indexOf(k) % 3 === 0 })
  assert.ok(m.kept[0].rate <= 1 && m.kept[0].rate >= 0.5)
})
console.log(`# ${n} passed`)
