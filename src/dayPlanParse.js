// "Plan my day in words" (pure, no React): "gym at 7, 2h on the report this morning, call mum after lunch,
// groceries, read before bed" -> one item per thing with an exact time, a length and/or a part of the day.
// Items split on new lines, bullets, commas, semicolons, "then" and "and". Dates, priorities and tags still go
// through buildTask (taskParse.js); an item that names an existing open task reuses it instead of duplicating.
import { buildTask } from './taskParse.js'
import { keyOf } from './taskDates.js'

const B = '(?<![\\p{L}\\p{N}:.@])', E = '(?![\\p{L}\\p{N}])'
const rx = (src, f = 'iu') => new RegExp(src, f)
const pad = n => String(n).padStart(2, '0')
const hm = (h, m = 0) => `${pad(h)}:${pad(m)}`

// one optional bullet (- * + • –) or number (1. 2)) then one optional checkbox ([ ], [x])
const PREFIX = /^\s*(?:(?:[-*+•–]|\d{1,3}[.)])(?=\s|$)\s*)?(?:\[([ xX]?)\](?=\s|$)\s*)?/
const SEP = /\s*;\s*|,(?!\d)\s*|\s+(?:and\s+)?(?:then|after that|followed by)\s+/i
const LEAD = /^(?:(?:and|then|also|next|after that|finally)\b[\s,]*)+/i
const words = s => s.trim().split(/\s+/).filter(Boolean).length

/** "and" splits two things ("gym and groceries", "call mum and email Sam"), not "buy salt and pepper" */
function splitAnd(part) {
  const out = []
  for (const p of part.split(/\s+and\s+/i)) {
    if (out.length && words(p) === 1 && words(out[out.length - 1]) > 1) out[out.length - 1] += ' and ' + p
    else out.push(p)
  }
  return out
}

/** the things in a typed or pasted day: separators split, bullets stripped, ticked boxes and duplicates dropped */
export function splitPlan(text, max = 30) {
  const out = [], seen = new Set()
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const m = raw.match(PREFIX)
    if (m[1] === 'x' || m[1] === 'X') continue
    for (const part of raw.slice(m[0].length).split(SEP)) {
      for (const p of splitAnd(part.replace(LEAD, '').trim())) {
        const line = p.replace(LEAD, '').trim(), key = line.toLowerCase().replace(/\s+/g, ' ')
        if (!line || seen.has(key)) continue
        seen.add(key); out.push(line)
        if (out.length >= max) return out
      }
    }
  }
  return out
}

const PARTS = [
  ['first', 'first thing(?: in the morning)?|as soon as i wake(?: up)?|when i wake(?: up)?'],
  ['afternoon', '(?:after|post)[\\s-]lunch|(?:in the |this )?afternoon'],
  ['morning', 'before lunch|(?:in the |this |tomorrow )?morning'],
  ['lunch', '(?:at |over )?lunch ?time|at lunch'],
  ['bed', 'before (?:bed(?:time)?|sleep|sleeping)|at bedtime'],
  ['evening', '(?:in the |this )?evening|tonight|after (?:dinner|work)'],
]
const LATE = new Set(['afternoon', 'evening', 'bed'])
// a bare "at 7": 7-11 am, 12 noon, 1-6 pm; later in the day once a part says so ("at 7 in the evening")
const bareHour = (h, part) => (h >= 12 ? h : LATE.has(part) ? h + 12 : h <= 6 ? h + 12 : h)
const to24 = (h, ap) => (ap ? (ap.toLowerCase() === 'pm' ? (h % 12) + 12 : h % 12) : null)

const DURS = [
  [`${B}(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*h(?:ours?|rs?)?\\s*(\\d{1,2})\\s*(?:m(?:in(?:ute)?s?)?)?${E}`, m => Math.round(+m[1] * 60) + +m[2]],
  [`${B}(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:h|hrs?|hours?)${E}`, m => Math.round(+m[1] * 60)],
  [`${B}(?:for\\s+)?(\\d+)\\s*(?:m|mins?|minutes?)${E}`, m => +m[1]],
  [`${B}(?:for\\s+)?(?:a\\s+)?quarter of an hour${E}`, () => 15],
  [`${B}(?:for\\s+)?half an? hour${E}`, () => 30],
  [`${B}(?:for\\s+)?(?:an?|one)\\s+hour(?:\\s+and\\s+a\\s+half)?${E}`, m => (/half/i.test(m[0]) ? 90 : 60)],
  [`${B}(?:for\\s+)?(?:a\\s+)?couple(?:\\s+of)?\\s+hours${E}`, () => 120],
]

/** one thing: { title, at?: 'HH:MM', dur?: minutes, part?, due? (another day), tags, urgent, important, repeat } */
export function parseItem(text, now = new Date()) {
  let s = ' ' + String(text ?? '').replace(/\s+/g, ' ') + ' '
  const cut = (m) => { s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length) }
  let at = null, dur = null, part = null, bare = null

  // ranges first: "9-11", "9:30–10:15", "from 1 to 2:30pm"
  const T = '(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?'
  const r = s.match(rx(`${B}(?:from\\s+)?${T}\\s*[-–]\\s*${T}${E}`)) || s.match(rx(`${B}from\\s+${T}\\s+(?:to|until|till)\\s+${T}${E}`))
  if (r) {
    cut(r)
    const [h1, m1, a1, h2, m2, a2] = [+r[1], +(r[2] || 0), r[3], +r[4], +(r[5] || 0), r[6]]
    const end = to24(h2, a2) ?? bareHour(h2, null)
    let start = to24(h1, a1) ?? (a2 && h1 % 12 <= h2 % 12 ? to24(h1, a2) : bareHour(h1, null))
    let e = end * 60 + m2
    if (e <= start * 60 + m1) e += 720
    at = hm(start, m1); dur = e - (start * 60 + m1)
  }
  if (dur == null) for (const [src, f] of DURS) { const m = s.match(rx(src)); if (m) { dur = f(m); cut(m); break } }
  if (!at) {
    let m
    if ((m = s.match(rx(`${B}(?:at\\s+|@\\s*)?(\\d{1,2}):(\\d{2})\\s*(am|pm)?${E}`)))) { cut(m); m[3] ? (at = hm(to24(+m[1], m[3]), +m[2])) : (bare = [+m[1], +m[2]]) }
    else if ((m = s.match(rx(`${B}(?:at\\s+|@\\s*)?(\\d{1,2})\\s*(am|pm)${E}`)))) { cut(m); at = hm(to24(+m[1], m[2])) }
    else if ((m = s.match(rx(`(?:${B}at\\s+|@\\s*)(\\d{1,2})(?![\\d:.\\p{L}])`)))) { cut(m); bare = [+m[1], 0] }
    else if ((m = s.match(rx(`${B}(?:at\\s+)?(?:noon|midday)${E}`)))) { cut(m); at = '12:00' }
  }
  for (const [name, src] of PARTS) { const m = s.match(rx(`${B}(?:${src})${E}`)); if (m) { part = name; cut(m); break } }
  if (bare && bare[0] <= 23) at = hm(bare[0] > 12 ? bare[0] : bareHour(bare[0], part), bare[1])

  s = s.replace(/\s+/g, ' ').trim().replace(LEAD, '')
    .replace(/^(?:i\s+(?:need|want|have|should|must|will|gotta)\s+(?:to\s+)?|i'll\s+|(?:need|want|have)\s+to\s+|gotta\s+)/i, '')
  const t = buildTask(s, { skip: ['time'] }, now)
  let title = t.title.replace(/(?:\s+(?:at|for|in|on|by|from|to|the|then|and|this))+$/i, '').trim()
  if (/^on\s/i.test(title)) title = 'Work ' + title
  title = title.replace(/^of\s+/i, '')
  title = title.charAt(0).toUpperCase() + title.slice(1)
  const due = t.due && t.due !== keyOf(now) ? t.due : null
  return { title, at, dur, part, due, tags: t.tags, urgent: t.urgent, important: t.important, repeat: t.repeat }
}

const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'on', 'for', 'with', 'of', 'and', 'do', 'work', 'some', 'go', 'get', 'at', 'in', 'up', 'finish'])
const VERBS = new Set(['write', 'read', 'make', 'start', 'review', 'prepare', 'prep', 'plan', 'draft', 'send', 'call', 'email', 'buy', 'fix', 'clean'])
// meaningful words; verbs like "write" only count when there is nothing else ("Email" alone)
const tokens = s => {
  const ws = String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !STOP.has(w))
  const named = ws.filter(w => !VERBS.has(w))
  return named.length ? named : ws
}

/** the open task an item names: every meaningful word of one title is in the other and covers at least half of
 *  the other's words; most shared words wins */
export function matchTask(title, tasks = [], used = new Set()) {
  const a = tokens(title)
  if (!a.length) return null
  let best = null, score = 0
  for (const t of tasks) {
    if (t.done || used.has(t.id)) continue
    const b = tokens(t.title)
    const n = a.filter(w => b.includes(w)).length
    const ok = n && ((n === a.length && n >= b.length / 2) || (n === b.length && n >= a.length / 2))
    const sc = ok ? n * 100 - b.length : 0
    if (sc > score) { best = t; score = sc }
  }
  return best
}

/** the whole day: [{ key, title, at, dur, part, due, tags, urgent, important, repeat, taskId? }], typed order */
export function parseDayPlan(text, { tasks = [], now = new Date() } = {}) {
  const used = new Set(), out = []
  splitPlan(text).forEach((line, i) => {
    const it = parseItem(line, now)
    if (!it.title) return
    const t = matchTask(it.title, tasks, used)
    if (t) { used.add(t.id); out.push({ key: 'p' + i, ...it, title: t.title, taskId: t.id }) }
    else out.push({ key: 'p' + i, ...it })
  })
  return out
}
