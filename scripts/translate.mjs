// Translate the app's strings with Google Gemini, ahead of time (never at run time: the app stays offline and private).
// Only the app's own English UI text is sent, never anything a user wrote.
//
//   GEMINI_API_KEY=… node scripts/translate.mjs ja es fr        (languages are ISO codes)
//   GEMINI_API_KEY=… node scripts/translate.mjs --all           (every code in LANGS below)
//   node scripts/translate.mjs ja --dry                         (no network: count what is missing)
//   --redo   translate everything again, not only the missing strings
// Model: GEMINI_MODEL (default gemini-3.5-flash). Get a key at https://aistudio.google.com/apikey.
// Results go to src/locales/<code>.json ({ "English": "translation" }); review a few before you release.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { batches, checkAnswer, promptFor } from './translate-lib.mjs'

const LANGS = { ja: 'Japanese', es: 'Spanish', fr: 'French', de: 'German', pt: 'Brazilian Portuguese', zh: 'Simplified Chinese', ko: 'Korean', it: 'Italian', hi: 'Hindi', id: 'Indonesian', tr: 'Turkish', ru: 'Russian', nl: 'Dutch', pl: 'Polish', vi: 'Vietnamese', th: 'Thai' }
const args = process.argv.slice(2), flag = f => args.includes(f)
const codes = flag('--all') ? Object.keys(LANGS) : args.filter(a => !a.startsWith('--'))
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash', KEY = process.env.GEMINI_API_KEY
if (!codes.length) { console.error('usage: node scripts/translate.mjs ja es … | --all   [--dry] [--redo]'); process.exit(1) }
if (!existsSync('src/locales/_keys.json')) { console.error('run: node scripts/i18n-extract.mjs first'); process.exit(1) }
if (!KEY && !flag('--dry')) { console.error('set GEMINI_API_KEY (https://aistudio.google.com/apikey)'); process.exit(1) }
const keys = JSON.parse(readFileSync('src/locales/_keys.json', 'utf8'))
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function ask(lang, strings, code) {
  let why = ''
  for (let tryN = 0; tryN < 6; tryN++) {
    if (tryN) await sleep(/^HTTP (429|503)/.test(why) ? 20000 * tryN : 1500 * tryN) // 429 or 503: a limit or a busy model, so wait it out
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
        body: JSON.stringify({ contents: [{ parts: [{ text: promptFor(lang, strings) }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: { type: 'ARRAY', items: { type: 'STRING' } } } }),
      })
      if (!res.ok) { why = `HTTP ${res.status} ${(await res.text()).slice(0, 200)}`; continue }
      const text = (await res.json()).candidates?.[0]?.content?.parts?.map(p => p.text).join('') || ''
      let got; try { got = JSON.parse(text) } catch { why = 'not JSON'; continue }
      why = checkAnswer(strings, got, code); if (!why) return got
    } catch (e) { why = String(e) }
  }
  throw new Error(`gave up on a batch: ${why}`)
}

mkdirSync('src/locales', { recursive: true })
for (const code of codes) {
  const lang = LANGS[code]; if (!lang) { console.error(`unknown language code "${code}" (add it to LANGS in scripts/translate.mjs)`); process.exit(1) }
  const file = `src/locales/${code}.json`
  const have = existsSync(file) && !flag('--redo') ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const todo = keys.filter(k => !have[k])
  console.log(`${code} (${lang}): ${todo.length} of ${keys.length} to translate`)
  if (flag('--dry') || !todo.length) continue
  for (const [i, b] of batches(todo, 40).entries()) {
    const out = await ask(lang, b, code)
    b.forEach((k, j) => { have[k] = out[j] })
    writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(have).sort(([a], [b2]) => a.localeCompare(b2))), null, 1) + '\n') // saved after every batch
    console.log(`  batch ${i + 1} done`)
  }
}
