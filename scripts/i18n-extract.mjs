// Collects every English string passed to tr() into src/locales/_keys.json (the source list scripts/translate.mjs works from).
//   node scripts/i18n-extract.mjs            write the list
//   node scripts/i18n-extract.mjs --check    also report text that is still not wrapped (needs a human: it has {variables})
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { keysIn } from './translate-lib.mjs'

const files = readdirSync('src').filter(f => /\.jsx?$/.test(f) && f !== 'i18n.js').map(f => `src/${f}`)
const keys = new Set(), loose = []
for (const f of files) {
  const code = readFileSync(f, 'utf8')
  for (const k of keysIn(code)) keys.add(k)
  if (process.argv.includes('--check') && f.endsWith('.jsx'))
    for (const m of code.matchAll(/(?<![=\-<\w)\]])>([^<>\n]*\{[^<>\n]*\}[^<>\n]*|[A-Za-z][^<>{}\n]*)</g)) if (/[A-Za-z]{3,}/.test(m[1].replace(/\{[^}]*\}/g, ''))) loose.push(`${f}: ${m[1].trim().slice(0, 70)}`)
}
mkdirSync('src/locales', { recursive: true })
writeFileSync('src/locales/_keys.json', JSON.stringify([...keys].sort(), null, 1) + '\n')
// _pseudo.json: every string wrapped in « » (placeholders kept), so a screenshot shows at a glance what is not translated yet
writeFileSync('src/locales/_pseudo.json', JSON.stringify(Object.fromEntries([...keys].sort().map(k => [k, `«${k}»`])), null, 1) + '\n')
console.log(`${keys.size} strings → src/locales/_keys.json (+ _pseudo.json)`)
if (loose.length) { console.log(`\n${loose.length} pieces of text not wrapped yet (they contain {variables}):`); loose.slice(0, 40).forEach(l => console.log('  ' + l)) }
