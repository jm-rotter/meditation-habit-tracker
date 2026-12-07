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

/** a model answer for `src` strings is usable only if it is an array of the same length whose items keep every {placeholder} */
export function checkAnswer(src, got) {
  if (!Array.isArray(got) || got.length !== src.length) return `expected ${src.length} strings, got ${Array.isArray(got) ? got.length : typeof got}`
  for (let i = 0; i < src.length; i++) {
    if (typeof got[i] !== 'string' || !got[i].trim()) return `empty translation for "${src[i]}"`
    if (placeholders(src[i]) !== placeholders(got[i])) return `placeholders changed in "${src[i]}" → "${got[i]}"`
  }
  return null
}

export const promptFor = (lang, strings) => `You translate the user interface of "Daylily", a calm, private habit tracker, day planner, focus timer and meditation app, from English into ${lang}.
Rules:
- Return ONLY a JSON array of strings: the translations, in the same order and the same count as the input.
- Keep {placeholders} such as {n} or {name} exactly as written. Keep emoji, numbers and punctuation style.
- Keep the app name Daylily and the words Coach, Quick Add untranslated only if there is no natural equivalent; otherwise translate.
- Short, plain, friendly wording that fits a button or a label. Use the polite everyday register, not formal or stiff.
- Do not add explanations.
Input (JSON array):
${JSON.stringify(strings)}`
