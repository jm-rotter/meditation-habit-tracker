import assert from 'node:assert/strict'
import { batches, checkAnswer, keysIn, placeholders, promptFor, wrongLanguage } from '../scripts/translate-lib.mjs'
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
t('wrongLanguage: kana in a French answer is rejected, French text is not', () => { assert.equal(wrongLanguage('fr', 'Add a habit', '習慣を追加'), true); assert.equal(wrongLanguage('fr', 'Add a habit', 'Ajouter une habitude'), false) })
t('wrongLanguage: zh needs Han, ko needs Hangul, ja needs kana or Han', () => { assert.equal(wrongLanguage('zh', 'Add a habit', 'Ajouter'), true); assert.equal(wrongLanguage('zh', 'Add a habit', '添加习惯'), false); assert.equal(wrongLanguage('ko', 'Add a habit', '添加习惯'), true); assert.equal(wrongLanguage('ko', 'Add a habit', '습관 추가'), false); assert.equal(wrongLanguage('ja', 'Add a habit', 'Add a habit!'), true) })
t('wrongLanguage: brand names and symbols are left alone', () => { assert.equal(wrongLanguage('ja', 'Daylily', 'Daylily'), false); assert.equal(wrongLanguage('ko', '· {n}', '· {n}'), false) })
t('checkAnswer with a code rejects the wrong language', () => assert.match(checkAnswer(['Add a habit'], ['習慣を追加'], 'es'), /not in the target language/))
console.log(`translate: ${n} passed, 0 failed`)
