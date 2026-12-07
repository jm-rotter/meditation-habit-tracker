// Wraps the English text in JSX with tr() (src/i18n.js) by editing the syntax tree, so it only touches text a person sees:
//   • JSX text, with the {variables} inside a sentence turned into placeholders: "{n} of {m} done"
//   • display props: aria-label, placeholder, title, alt, text, label, body, hint
//   • quoted strings and `templates` inside {…} in JSX children, e.g. {done ? 'Done' : 'Open'}
//   • toast('…') and toast(`…`) messages
// It skips strings already inside tr()/tx(). Safe to run again. Needs @babel/parser (present through the build tools).
//   node scripts/i18n-wrap.mjs [files…]      (default: every src/*.jsx)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parse } from '@babel/parser'

const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('src').filter(f => f.endsWith('.jsx')).map(f => `src/${f}`)
const PROPS = new Set(['aria-label', 'placeholder', 'title', 'alt', 'text', 'label', 'body', 'hint'])
const SKIP_TAGS = new Set(['code', 'pre', 'style', 'script', 'kbd', 'svg', 'path'])
const q = s => JSON.stringify(s)
const wordy = s => /[A-Za-z]{2}/.test(s.replace(/\{\w+\}/g, ''))
const entities = s => s.replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (m, c) => String.fromCharCode(+c))

/** the string React renders for a JSX text node: lines trimmed, blank lines dropped, joined by a space */
function jsxText(raw) {
  const lines = raw.split(/\r\n|\n|\r/)
  let out = ''
  lines.forEach((l, i) => {
    let t = l.replace(/\t/g, ' ')
    if (i !== 0) t = t.replace(/^ +/, '')
    if (i !== lines.length - 1) t = t.replace(/ +$/, '')
    if (t) { if (i !== lines.length - 1 && lines.slice(i + 1).some(x => x.trim())) t += ' '; out += t }
  })
  return out
}
const isCall = (n, names) => n.type === 'CallExpression' && n.callee.type === 'Identifier' && names.includes(n.callee.name)
const simple = e => e.type === 'Identifier' || (e.type === 'MemberExpression' && !e.computed && simple(e.object) && e.property.type === 'Identifier')
const holds = (n, types) => { let f = false; (function w(x) { if (!x || typeof x !== 'object' || f) return; if (Array.isArray(x)) return x.forEach(w); if (types.includes(x.type)) { f = true; return } for (const k in x) if (k !== 'loc' && k !== 'start' && k !== 'end') w(x[k]) })(n); return f }

function convert(src) {
  const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] })
  const edits = []
  const names = (parts, used = {}) => parts.map(e => { let k = simple(e) ? src.slice(e.start, e.end).replace(/\W+/g, '_') : 'v'; if (k === 'v' || used[k]) { let i = 1; while (used[`v${i}`]) i++; k = `v${i}` } used[k] = 1; return k })
  const call = (key, parts) => {
    const ks = names(parts)
    return `tr(${q(key)}${parts.length ? `, { ${parts.map((e, i) => (e.type === 'Identifier' && ks[i] === e.name ? ks[i] : `${ks[i]}: ${src.slice(e.start, e.end)}`)).join(', ')} }` : ''})`
  }
  const keyFrom = (strs, parts) => { const ks = names(parts); return strs.map((s, i) => s + (i < parts.length ? `{${ks[i]}}` : '')).join('') }

  // strings and templates shown through {…}: a literal, or the branches of ?:, &&, ||, ??
  function strings(e, out) {
    if (!e) return
    if (e.type === 'StringLiteral') { if (wordy(e.value)) out.push({ n: e, kind: 's' }) }
    else if (e.type === 'TemplateLiteral') { if (wordy(e.quasis.map(x => x.value.cooked).join('{}'))) out.push({ n: e, kind: 't' }) }
    else if (e.type === 'ConditionalExpression') { strings(e.consequent, out); strings(e.alternate, out) }
    else if (e.type === 'LogicalExpression') strings(e.right, out)
    else if (e.type === 'ParenthesizedExpression') strings(e.expression, out)
  }
  const wrapStr = ({ n, kind }) => {
    if (kind === 's') edits.push([n.start, n.end, `tr(${q(n.value)})`])
    else {
      const strs = n.quasis.map(x => x.value.cooked)
      if (strs.some(s => s == null) || n.expressions.some(x => holds(x, ['TemplateLiteral', 'JSXElement']))) return
      edits.push([n.start, n.end, call(keyFrom(strs, n.expressions), n.expressions)])
    }
  }

  function walk(n, inTr) {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(x => walk(x, inTr))
    if (n.type && (isCall(n, ['tr', 'tx']))) return
    if (n.type === 'JSXOpeningElement' || n.type === 'JSXAttribute') {
      if (n.type === 'JSXAttribute') {
        const nm = n.name.type === 'JSXIdentifier' ? n.name.name : ''
        if (PROPS.has(nm) && n.value) {
          if (n.value.type === 'StringLiteral' && wordy(n.value.value)) edits.push([n.value.start, n.value.end, `{tr(${q(entities(n.value.value))})}`])
          else if (n.value.type === 'JSXExpressionContainer') { const o = []; strings(n.value.expression, o); o.forEach(wrapStr) }
        }
      }
    }
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'toast' && n.arguments[0]) { const o = []; strings(n.arguments[0], o); o.forEach(wrapStr) }
    if (n.type === 'JSXElement' || n.type === 'JSXFragment') {
      const tag = n.type === 'JSXElement' && n.openingElement.name.type === 'JSXIdentifier' ? n.openingElement.name.name : ''
      if (!SKIP_TAGS.has(tag)) childRuns(n.children)
      else return
    }
    for (const k in n) if (k !== 'loc' && k !== 'start' && k !== 'end' && k !== 'type') walk(n[k], inTr)
  }

  function childRuns(children) {
    let run = []
    const flush = () => {
      const r = run; run = []
      if (!r.some(x => x.type === 'JSXText') && !r.some(x => x.type === 'JSXExpressionContainer' && (() => { const o = []; strings(x.expression, o); return o.length })())) return
      if (!r.some(x => x.type === 'JSXText')) return // string-only expressions are wrapped by the generic pass below
      const strs = [], parts = []
      let cur = ''
      for (const x of r) {
        if (x.type === 'JSXText') cur += entities(jsxText(x.value))
        else { strs.push(cur); cur = ''; parts.push(x.expression) }
      }
      strs.push(cur)
      const whole = strs.join('{}')
      if (!wordy(whole)) return
      const lead = /^ /.test(strs[0]) ? ' ' : '', trail = / $/.test(strs[strs.length - 1]) ? ' ' : ''
      strs[0] = strs[0].replace(/^ +/, ''); strs[strs.length - 1] = strs[strs.length - 1].replace(/ +$/, '')
      if (!strs.join('').trim() && !parts.length) return
      edits.push([r[0].start, r[r.length - 1].end, `${lead}{${call(keyFrom(strs, parts), parts)}}${trail}`])
    }
    for (const c of children) {
      const text = c.type === 'JSXText'
      const expr = c.type === 'JSXExpressionContainer' && c.expression.type !== 'JSXEmptyExpression' && !holds(c.expression, ['JSXElement', 'JSXFragment', 'ArrowFunctionExpression', 'FunctionExpression', 'ConditionalExpression', 'LogicalExpression', 'StringLiteral', 'TemplateLiteral'])
      if (text || expr) run.push(c)
      else {
        flush()
        if (c.type === 'JSXExpressionContainer') { const o = []; strings(c.expression, o); o.forEach(wrapStr) }
      }
    }
    flush()
  }
  walk(ast.program, false)
  // drop edits nested inside another edit (outer wins), then apply from the end
  edits.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const kept = []
  for (const e of edits) if (!kept.length || e[0] >= kept[kept.length - 1][1]) kept.push(e)
  let out = src
  for (const [s, e, t] of kept.reverse()) out = out.slice(0, s) + t + out.slice(e)
  return { out, n: kept.length }
}

let total = 0
for (const f of files) {
  const src = readFileSync(f, 'utf8')
  let { out, n } = convert(src)
  if (!n) continue
  if (!/import \{[^}]*\btr\b[^}]*\} from '\.\/i18n\.js'/.test(out)) {
    out = /from '\.\/i18n\.js'/.test(out)
      ? out.replace(/import \{([^}]*)\} from '\.\/i18n\.js'/, (m, a) => `import { ${a.trim()}, tr } from './i18n.js'`)
      : out.replace(/^((?:import [^\n]*\n)+)/m, `$1import { tr } from './i18n.js'\n`)
  }
  parse(out, { sourceType: 'module', plugins: ['jsx'] }) // never write a file that no longer parses
  writeFileSync(f, out); total += n; console.log(`${f}: ${n}`)
}
console.log(`wrapped ${total}`)
