// Every class selector in index.css must be used somewhere in src/*.js, src/*.jsx or index.html.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
// Class names built at runtime, so they never appear whole in the source.
const RUNTIME = [
  /^cs-(up|down|flat)$/, // consistency trend: `cs-${dir}`
  /^tone-/, // `tone-${tone}`
  /^q-/, // matrix quadrants: `q-${quadrant}`
  /^m[0-5]$/, // mood calendar levels: `m${mood}`
]

/** class names used in selectors (comments and declarations ignored) */
export function cssClasses(css) {
  const out = new Set()
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const re = /([^{};]*)\{/g
  for (let m; (m = re.exec(text));) {
    const prelude = m[1].trim()
    if (prelude.startsWith('@')) continue
    for (const c of prelude.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) out.add(c[1])
  }
  return out
}

const srcFiles = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? srcFiles(join(dir, e.name)) : /\.(js|jsx)$/.test(e.name) ? [join(dir, e.name)] : [])

const source = [...srcFiles(join(root, 'src')), join(root, 'index.html')].map(f => readFileSync(f, 'utf8')).join('\n')
const used = name => new RegExp(`(^|[^\\w-])${name.replace(/[-]/g, '\\-')}($|[^\\w-])`).test(source)

let pass = 0, fail = 0
const t = (name, ok, detail = '') => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${detail ? `\n   ${detail}` : ''}`) } }

const eq = (name, actual, expected) => t(name, actual === expected, `got ${actual}, want ${expected}`)
eq('parser finds classes in nested rules', [...cssClasses('@media (x) { .a, .b:hover > .c-d { color: red } } /* .gone */ .e::after { content: ".f" }')].join(), 'a,b,c-d,e')
eq('parser skips numbers', [...cssClasses('.x { transition: opacity .2s }')].join(), 'x')

const classes = cssClasses(readFileSync(join(root, 'src/index.css'), 'utf8'))
const unused = [...classes].filter(c => !RUNTIME.some(r => r.test(c)) && !used(c)).sort()
t('every class in index.css is used', unused.length === 0, `unused: ${unused.join(' ')}`)

console.log(`cssUsage: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
