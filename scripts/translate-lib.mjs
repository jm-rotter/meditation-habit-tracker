// Pure helpers for scripts/translate.mjs (tested in tests/translate.test.mjs).
export const placeholders = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')
export const batches = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

/** English strings in source code: every tr('…') / tx('…') with a plain literal */
export function keysIn(code) {
  const out = new Set()
  for (const m of code.matchAll(/\b(?:tr|tx)\(\s*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)')/g)) {
    const raw = m[1] ?? m[2]
    out.add(raw.replace(/\\(["'\\])/g, '$1').replace(/\\n/g, '\n'))
  }
  return out
}

const KANA = /[\u3040-\u30ff]/, HAN = /[\u3400-\u9fff]/, HANGUL = /[\uac00-\ud7af]/
/** the target language's script must show up in a real sentence, and Japanese kana must not leak into other languages */
export function wrongLanguage(code, src, out) {
  if (src === out || !/[A-Za-z]{4}/.test(src.replace(/\{\w+\}/g, ''))) return false
  if (code !== 'ja' && KANA.test(out)) return true
  if (code === 'ja') return !(KANA.test(out) || HAN.test(out))
  if (code === 'zh') return !HAN.test(out)
  if (code === 'ko') return !HANGUL.test(out)
  return HAN.test(out) || HANGUL.test(out)
}

/** a model answer for `src` strings is usable only if it is an array of the same length whose items keep every {placeholder} (and, given a language code, are in that language) */
export function checkAnswer(src, got, code) {
  if (!Array.isArray(got) || got.length !== src.length) return `expected ${src.length} strings, got ${Array.isArray(got) ? got.length : typeof got}`
  for (let i = 0; i < src.length; i++) {
    if (typeof got[i] !== 'string' || !got[i].trim()) return `empty translation for "${src[i]}"`
    if (placeholders(src[i]) !== placeholders(got[i])) return `placeholders changed in "${src[i]}" → "${got[i]}"`
    if (code && wrongLanguage(code, src[i], got[i])) return `not in the target language (${code}): "${src[i]}" → "${got[i]}"`
  }
  return null
}

export const promptFor = (lang, strings) => `The target language is ${lang}. Write every translation in ${lang}, whatever language this request or your account is set to; never answer in Japanese unless the target is Japanese.\nYou translate the user interface of "Daylily", a calm, private habit tracker, day planner, focus timer and meditation app, from English into ${lang}.
Rules:
- Return ONLY a JSON array of strings: the translations, in the same order and the same count as the input.
- Keep {placeholders} such as {n} or {name} exactly as written. Keep emoji, numbers and punctuation style.
- Keep the app name Daylily and the words Coach, Quick Add untranslated only if there is no natural equivalent; otherwise translate.
- Short, plain, friendly wording that fits a button or a label. Use the polite everyday register, not formal or stiff.
- Do not add explanations.
Input (JSON array):
${JSON.stringify(strings)}`
