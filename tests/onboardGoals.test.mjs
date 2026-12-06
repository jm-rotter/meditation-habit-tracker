import { splitSentences, planFromText, EXAMPLES } from '../src/onboardGoals.js'

let fail = 0
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) } }

eq('split on punctuation and newlines', splitSentences('Sleep 8 hours. Meditate every morning!\nRead more'), ['Sleep 8 hours', 'Meditate every morning', 'Read more'])
eq('split on and-joined clauses is NOT done', splitSentences('no Instagram and TikTok before 11am'), ['no Instagram and TikTok before 11am'])
eq('split keeps decimals', splitSentences('sleep 7.5 hours; walk daily'), ['sleep 7.5 hours', 'walk daily'])
eq('empty text', splitSentences('  \n . '), [])
eq('capped at 6', splitSentences('a. b. c. d. e. f. g. h').length, 6)

const p = planFromText('No Instagram before 11am. Meditate every morning. Be kinder to myself')
eq('count', p.length, 3)
eq('goal item', [p[0].kind, p[0].rule.kind], ['goal', 'appWindow'])
eq('habit-kind rule becomes habit with name', [p[1].kind, p[1].name], ['habit', 'Meditate'])
eq('habit-kind keeps its rule', p[1].rule.kind, 'habit')
eq('unparseable becomes habit', [p[2].kind, p[2].name, p[2].rule], ['habit', 'Be kinder to myself', null])
eq('every item has a stable key', p.every(x => typeof x.key === 'string' && x.key), true)
eq('duplicates removed', planFromText('Walk daily. walk daily').length, 1)
eq('long unparseable name truncated', planFromText('x'.repeat(100))[0].name.length <= 40, true)
eq('every example yields one item', EXAMPLES.length === 6 && EXAMPLES.every(e => planFromText(e).length === 1), true)
eq('empty -> none', planFromText(''), [])
if (fail) { console.log(`${fail} failed`); process.exit(1) } else console.log('onboardGoals: ok')
