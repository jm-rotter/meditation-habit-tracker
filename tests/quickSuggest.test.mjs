import { quickSuggest, quickTags, titleRest } from '../src/quickSuggest.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const T = (title, created, extra = {}) => ({ id: title + created, title, created, done: false, tags: [], ...extra })
const tasks = [
  T('Pay rent', 100, { tags: ['home'], repeat: { every: 'month' }, est: 5 }),
  T('Pay rent', 300, { done: true, tags: ['home'] }),
  T('Pay rent', 200, { done: true, tags: ['home'] }),
  T('Pay taxes', 900),
  T('Call mum', 50),
  T('Plan trip', 500, { tags: ['fun', 'home'] }),
  T('Café stop', 10),
]

eq('empty history', quickSuggest('pay', []), [])
eq('under 2 chars', quickSuggest('p', tasks), [])
eq('most frequent first, then recent', quickSuggest('pa', tasks).map(s => s.title), ['Pay rent', 'Pay taxes'])
eq('recent breaks ties', quickSuggest('pl', tasks).map(s => s.title), ['Plan trip'])
eq('uses the latest copy for fields', quickSuggest('pay r', tasks)[0], { title: 'Pay rent', tags: ['home'], est: null, repeat: null })
eq('cap at 3', quickSuggest('pa', [...tasks, T('Pay bills', 1), T('Pay vet', 2)]).length, 3)
eq('custom limit', quickSuggest('pa', tasks, 1).length, 1)
eq('exact duplicate not suggested', quickSuggest('pay taxes', tasks), [])
eq('exact ignoring case', quickSuggest('PAY TAXES', tasks), [])
eq('ignores accents', quickSuggest('cafe', tasks).map(s => s.title), ['Café stop'])
eq('accent in query', quickSuggest('café', [T('Cafe stop', 1)]).map(s => s.title), ['Cafe stop'])
eq('matches word starts', quickSuggest('rent', tasks).map(s => s.title), ['Pay rent'])
eq('repeat kept from the newest copy', quickSuggest('call', [T('Call mum', 1, { repeat: { every: 'week' }, est: 10 })])[0], { title: 'Call mum', tags: [], est: 10, repeat: { every: 'week' } })
eq('tasks without titles are ignored', quickSuggest('pa', [{ id: 1 }, T('Pay x', 1)]).map(s => s.title), ['Pay x'])

eq('# lists tags by use', quickTags('#', tasks), ['home', 'fun'])
eq('# prefix', quickTags('call #ho', tasks), ['home'])
eq('# skips tags already typed', quickTags('x #home #', tasks), ['fun'])
eq('# exact tag not suggested', quickTags('#fun', tasks), [])
eq('no # no tags', quickTags('pay', tasks), [])
eq('# cap', quickTags('#', tasks, 1), ['home'])
eq('# empty history', quickTags('#', []), [])

eq('rest keeps date text', titleRest('pay re tomorrow 5pm', 'pay re'), ' tomorrow 5pm')
eq('rest empty when title moved', titleRest('tomorrow pay re', 'pay re'), '')
eq('rest drops typed tags', titleRest('pay re #h tomorrow', 'pay re'), ' tomorrow')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
