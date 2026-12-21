import { mergeQuestions, openQuestions, reviewDue, decide, questionStats } from '../src/questions.js'
import { checkWindows, blockerConfig } from '../src/goalBlocks.js'

let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime()

// merge: new ones in, duplicates and blanks out, asked ones count as decided
const a = { id: 'q1', at: at(22, 10), text: ' why is the sky blue ', status: 'open' }
let list = mergeQuestions([], [a, { id: 'q2', at: at(22, 11), text: 'x', status: 'asked' }, { id: 'q3', at: 1, text: '  ' }, { at: 1, text: 'no id' }], at(22, 12))
eq('merge count', list.map(q => q.id), ['q1', 'q2'])
eq('merge trims', list[0].text, 'why is the sky blue')
eq('asked decided', [list[1].status, list[1].decidedAt], ['asked', at(22, 11)])
eq('merge again is a no-op', mergeQuestions(list, [a], at(22, 12)), list)
eq('unknown status is open', mergeQuestions([], [{ id: 'z', at: 5, text: 't', status: 'weird' }], 10)[0].status, 'open')
eq('old decided pruned, old open kept', mergeQuestions([{ id: 'o', at: 0, text: 'a', status: 'dropped', decidedAt: 0 }, { id: 'p', at: 0, text: 'b', status: 'open' }], [], at(22, 12)).map(q => q.id), ['p'])

// review: from the evening on, or when an older question is waiting
eq('open', openQuestions(list).map(q => q.id), ['q1'])
eq('not before 18', reviewDue(list, new Date(at(22, 17, 59))), false)
eq('at 18', reviewDue(list, new Date(at(22, 18))), true)
eq('custom hour', reviewDue(list, new Date(at(22, 19)), 20), false)
eq('yesterday waiting', reviewDue(list, new Date(at(23, 8))), true)
eq('nothing open', reviewDue(decide(list, 'q1', 'dropped'), new Date(at(22, 21))), false)
eq('empty', reviewDue([], new Date(at(22, 21))), false)

// decide + stats
list = decide(list, 'q1', 'dropped', at(22, 20))
eq('decided', [list[0].status, list[0].decidedAt], ['dropped', at(22, 20)])
eq('stats', questionStats(list, at(22, 21)), { saved: 2, asked: 1, dropped: 1 })
eq('stats window', questionStats(list, at(31, 21)), { saved: 0, asked: 0, dropped: 0 })

// check times -> blocked gaps between them
const GM = 'com.google.android.gm'
const gm = (checks, checkMin) => ({ pkg: GM, label: 'Gmail', when: 'batch', checks, checkMin })
eq('three checks', checkWindows(gm(['13:00', '09:00', '18:00'], 20)).map(w => [w.from, w.to]), [['09:20', '13:00'], ['13:20', '18:00'], ['18:20', '09:00']])
eq('text', checkWindows(gm(['09:00', '13:00'], 20))[0].text, 'Gmail at 9:00 am, 1:00 pm')
eq('one check', checkWindows(gm(['12:00'], 30)).map(w => [w.from, w.to]), [['12:30', '12:00']])
eq('default 20 min', checkWindows(gm(['08:00']))[0].from, '08:20')
eq('overlap merged', checkWindows(gm(['09:00', '09:10'], 20)).map(w => [w.from, w.to]), [['09:30', '09:00']])
eq('past midnight', checkWindows(gm(['23:50'], 20)).map(w => [w.from, w.to]), [['00:10', '23:50']])
eq('whole day open', checkWindows(gm(['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'], 240)), [])
eq('no checks', checkWindows(gm([], 20)), [])
eq('bad times dropped', checkWindows(gm(['25:00', 'x', '10:00'], 20)).length, 1)
eq('pkgs', checkWindows(gm(['10:00']))[0].pkgs, [GM])

// blockerConfig adds them next to goal windows, only for batch apps
const cfg = blockerConfig({ enabled: true, apps: [gm(['09:00']), { pkg: 'w', label: 'WhatsApp', when: 'new' }] }, [], { apps: {}, overrides: {}, days: {} })
eq('config windows', cfg.windows.map(w => w.pkgs[0]), [GM])
eq('config keeps apps', cfg.apps.length, 2)
eq('config limits', cfg.limits, [])

console.log(`questions: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
