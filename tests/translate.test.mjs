import assert from 'node:assert/strict'
import { batches, checkAnswer, keysIn, placeholders, promptFor } from '../scripts/translate-lib.mjs'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }

t('keysIn finds plain literals, both quote styles, and unescapes', () => assert.deepEqual([...keysIn(`a(tr("Add habit")); b(tr('It\\'s done')); c(tr(x)); d(tr(\`tpl\`))`)], ['Add habit', "It's done"]))
t('placeholders are compared as a set', () => { assert.equal(placeholders('{n} of {m}'), placeholders('{m} 中 {n}')); assert.notEqual(placeholders('{n}'), placeholders('n')) })
t('batches splits evenly', () => assert.deepEqual(batches([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]))
t('checkAnswer accepts a good answer', () => assert.equal(checkAnswer(['Hi {name}', 'Bye'], ['やあ {name}', 'さよなら']), null))
t('checkAnswer rejects a wrong length', () => assert.match(checkAnswer(['a', 'b'], ['x']), /expected 2/))
t('checkAnswer rejects a lost placeholder', () => assert.match(checkAnswer(['Hi {name}'], ['やあ']), /placeholders changed/))
t('checkAnswer rejects empty and non-string items', () => { assert.match(checkAnswer(['a'], ['']), /empty/); assert.match(checkAnswer(['a'], [3]), /empty/) })
t('prompt names the language and carries the strings', () => { const p = promptFor('Japanese', ['Add habit']); assert.ok(p.includes('into Japanese') && p.includes('["Add habit"]')) })
console.log(`translate: ${n} passed, 0 failed`)
