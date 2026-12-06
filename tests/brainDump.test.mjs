import { splitLines, buildBatch, isBatch } from '../src/brainDump.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const now = new Date(2026, 11, 6, 10, 0) // Sun 6 Dec 2026, 10:00 local

// blanks and whitespace
eq('blank lines dropped', splitLines('a\n\n  \nb\n'), ['a', 'b'])
eq('CRLF', splitLines('one\r\ntwo\r\n'), ['one', 'two'])
eq('trim', splitLines('   padded   \n\tTabbed\t'), ['padded', 'Tabbed'])
eq('empty text', splitLines(''), [])
eq('nullish text', splitLines(undefined), [])
// bullets, numbers, checkboxes
eq('dash', splitLines('- milk\n- eggs'), ['milk', 'eggs'])
eq('star', splitLines('* milk'), ['milk'])
eq('dot bullet', splitLines('• milk\n  • eggs'), ['milk', 'eggs'])
eq('numbered dot', splitLines('1. milk\n12. eggs'), ['milk', 'eggs'])
eq('numbered paren', splitLines('2) milk'), ['milk'])
eq('open box', splitLines('[ ] milk'), ['milk'])
eq('dash open box', splitLines('- [ ] milk\n* [ ] eggs'), ['milk', 'eggs'])
eq('checked skipped', splitLines('- [x] done thing\n- [X] also done\n[x] bare done\n- [ ] todo'), ['todo'])
eq('bullet only line dropped', splitLines('-\n•\n1.\nreal'), ['real'])
eq('hyphenated words kept', splitLines('re-read notes\n-5 degrees? pack coat'), ['re-read notes', '-5 degrees? pack coat'])
eq('number without separator kept', splitLines('2026 plan\n3 eggs'), ['2026 plan', '3 eggs'])
eq('inner dash kept', splitLines('- call - mom'), ['call - mom'])
// de-dupe, case and space insensitive, first wins
eq('dedupe', splitLines('Buy milk\nbuy  MILK\n- buy milk \nEggs'), ['Buy milk', 'Eggs'])
// cap
const many = Array.from({ length: 80 }, (_, i) => `task ${i + 1}`).join('\n')
eq('cap 50', splitLines(many).length, 50)
eq('cap keeps first', splitLines(many)[49], 'task 50')
eq('custom max', splitLines(many, 3), ['task 1', 'task 2', 'task 3'])
// single line
eq('single line', splitLines('Call mom tomorrow 5pm #family'), ['Call mom tomorrow 5pm #family'])

// isBatch
eq('isBatch 2 lines', isBatch('a\nb'), true)
eq('isBatch 1 line', isBatch('just one'), false)
eq('isBatch 1 line + blanks', isBatch('\n just one \n\n'), false)
eq('isBatch dupes collapse', isBatch('same\nSame'), false)
eq('isBatch checked + one', isBatch('- [x] done\n- [ ] open'), false)

// buildBatch: every line goes through buildTask
const b = buildBatch('- Call mom tomorrow 5pm #family\n- Pay rent fri !\n- #work\nGym every monday', {}, now)
eq('batch length', b.length, 4)
eq('batch keys unique', new Set(b.map(r => r.key)).size, 4)
eq('batch line', b[0].line, 'Call mom tomorrow 5pm #family')
eq('batch title', b[0].task.title, 'Call mom')
eq('batch date', b[0].task.due, '2026-12-07')
eq('batch time', b[0].task.time, '17:00')
eq('batch tag', b[0].task.tags, ['family'])
eq('batch priority', b[1].task.important, true)
eq('batch fri', b[1].task.due, '2026-12-11')
eq('batch empty title', b[2].task.title, '')
eq('batch empty title keeps tag', b[2].task.tags, ['work'])
eq('batch repeat', b[3].task.repeat?.every, 'week')
eq('batch defaults', buildBatch('a\nb', { defaults: { tags: ['home'] } }, now).map(r => r.task.tags), [['home'], ['home']])
eq('batch keys stable', buildBatch('a\nb', {}, now).map(r => r.key), buildBatch('a\nb', {}, now).map(r => r.key))
eq('batch empty', buildBatch('', {}, now), [])

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
