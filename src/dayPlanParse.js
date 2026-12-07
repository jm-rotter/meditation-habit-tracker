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
// words that only say how sure someone is ("maybe", "at some point"), stripped anywhere
const ANY = '(?:maybe|perhaps|probably|hopefully|sometime|at some point|if i can|if possible|if i have time)'
// how people start a sentence about their day ("I need to", "I'd like to", "try to", "remember to"), stripped from the front
const LEADING = "(?:(?:and|then|also|next|after that|finally|so|ok|okay|well)\\b[\\s,]*|i\\s+(?:really\\s+)?(?:need|want|have|should|must|will|gotta|got|ought)(?:\\s+to)?\\b\\s*|i(?:'d|\\s+would)\\s+(?:like|love)\\s+to\\s+|i'll\\s+|i'm\\s+going\\s+to\\s+|i\\s+(?:can|could|might|may)\\s+|(?:need|want|have|got)\\s+to\\s+|gotta\\s+|try\\s+(?:and|to)\\s+|(?:remember|don't\\s+forget)\\s+to\\s+|i\\s+)"
// verbs that make one word a thing of its own ("and run") or share an object ("read and reply to emails")
const VERB = new Set('run jog walk swim cycle bike ride read write call email text phone cook clean tidy wash shop pay buy fix finish review reply answer study stretch meditate nap rest pack plan practise practice train sleep work'.split(' '))
// one word that is a whole activity, so "call mum and groceries" is two things
const ACTIVITY = new Set('gym groceries laundry shopping dishes homework chores errands emails yoga pilates meditation breakfast lunch dinner cooking cleaning hoovering ironing gardening stretching reading journaling swimming running'.split(' '))

/** "and" splits two things ("gym and groceries", "call mum and email Sam", "finish the report and run"), not
 *  "buy salt and pepper", "meeting with Sam and Alex at 2" or "read and reply to emails" */
const timed = s => { const i = parseItem(s); return !!(i.at || i.part || i.till || i.dur) } // "report till lunch and gym": the time belongs to the report
function splitAnd(part) {
  const out = []
  for (const p of part.split(/\s+and\s+/i)) {
    const prev = out[out.length - 1], first = p.trim().split(/\s+/)[0].toLowerCase()
    const core = prev != null && parseItem(p)
    const name = /\p{Lu}\p{Ll}*$/u.test(prev ?? '') && /^\p{Lu}/u.test(p.trim()) && !VERB.has(first) // "Sam and Alex"
    const join = prev != null && ((words(prev) === 1 && VERB.has(prev.trim().toLowerCase()) && VERB.has(first)) || (words(prev) > 1 && name) ||
      (words(prev) > 1 && words(core.title) === 1 && !VERB.has(core.title.toLowerCase()) && !ACTIVITY.has(core.title.toLowerCase()) && !core.part && !rx(`${B}${ANY}${E}`).test(p) && !rx(`^${LEADING}`).test(p) && !timed(prev)))
    if (join) out[out.length - 1] += ' and ' + p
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

// "before/after" joins two things when what follows is a thing, not a time, a day or a part of the day
const NOT_THING = /^(?:it|it's|he|she|they|we|you|that|this|then|there|everyone|anyone|someone|the\s+(?:sun|rain|shops?\s+close))\b|^(?!i\s)(?:\S+\s+){1,2}(?:arrives?|comes?|leaves?|wakes?|starts?|ends?|begins?|closes?|opens?|goes|gets?\s+(?:home|back|here)|is|are|finishes|returns?)\b/i
const TIME = /^\d{1,2}(?::\d{2})?\s*(?:am|pm|o'?clock)?(?![\p{L}\p{N}])/iu // "before 9" is a time, not a thing called "9"
const isThing = (w, tail) => !TIME.test(tail) && !rx(`^(?:${PARTS.map(p => p[1]).join('|')})${E}`).test(`${w} ${tail}`) && !NOT_THING.test(tail) && !!parseItem(tail).title

/** splitPlan, plus "answer emails before the meeting" -> two things and "call mum after the gym" -> gym first */
export function planThings(text, max = 30) {
  const out = []
  for (const line of splitPlan(text, max)) {
    const m = [...line.matchAll(/\s+(before|after)\s+/gi)].find(m => m.index > 0 && isThing(m[1], line.slice(m.index + m[0].length)))
    if (!m) { out.push(line); continue }
    const a = line.slice(0, m.index), b = line.slice(m.index + m[0].length)
    out.push(...(m[1].toLowerCase() === 'before' ? [a, b] : [b, a]))
  }
  return out.slice(0, max)
}

const PARTS = [
  ['first', 'first thing(?: in the morning)?|as soon as i wake(?: up)?|when i wake(?: up)?|before (?:work|breakfast)'],
  ['afternoon', '(?:after|post)[\\s-](?:lunch|school)|(?:in the |this )?afternoon'],
  ['morning', 'before lunch|after breakfast|(?:in the |this |tomorrow )?morning'],
  ['lunch', '(?:at |over )?lunch ?time|at lunch'],
  ['bed', 'before (?:bed(?:time)?|sleep|sleeping)|at bedtime'],
  ['evening', '(?:in the |this )?evening|tonight|after (?:dinner|work)|before dinner'],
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

/** one thing: { title, at?: 'HH:MM', dur?: minutes, part?, till?: 'HH:MM', due? (another day), tags, urgent, important, repeat } */
export function parseItem(text, now = new Date()) {
  let s = ' ' + String(text ?? '').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ') + ' '
  const cut = (m) => { s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length) }
  let at = null, dur = null, part = null, bare = null, till = null
  s = s.replace(rx(`${B}${ANY}${E}`, 'giu'), ' ')

  // "report till lunch", "slides until 3": an end time (lunch and noon also mean the morning)
  const tl = s.match(rx(`${B}(?:till|until|til|'til|up to)\\s+(?:(lunch(?:\\s?time)?|noon|midday)|(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?)${E}`))
  if (tl) { cut(tl); till = tl[1] ? [12, 0] : [to24(+tl[2], tl[4]), +(tl[3] || 0), +tl[2]] }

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
  if (till) {
    const [h, m, raw] = till, end = h ?? bareHour(raw, part)
    if (end <= 23) till = hm(end, m); else till = null
    if (till === '12:00' && !part && !at) part = 'morning'
  }

  s = s.replace(/\s+/g, ' ').trim().replace(rx(`^${LEADING}+`), '').replace(/^(?:a|an|the)\s+/i, '')
  const t = buildTask(s, { skip: ['time'] }, now)
  let title = t.title.replace(/[\s,;:.]+$/, '').replace(/(?:\s+(?:at|for|in|on|by|from|to|the|then|and|this|before|after|till|until))+$/i, '').trim()
  if (/^on\s/i.test(title)) title = 'Work ' + title
  title = title.replace(/^of\s+/i, '')
  title = title.charAt(0).toUpperCase() + title.slice(1)
  const due = t.due && t.due !== keyOf(now) ? t.due : null
  return { title, at, dur, part, ...(till ? { till } : {}), due, tags: t.tags, urgent: t.urgent, important: t.important, repeat: t.repeat }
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
  planThings(text).forEach((line, i) => {
    const it = parseItem(line, now)
    if (!it.title) return
    const t = matchTask(it.title, tasks, used)
    if (t) { used.add(t.id); out.push({ key: 'p' + i, ...it, title: t.title, taskId: t.id }) }
    else out.push({ key: 'p' + i, ...it })
  })
  return out
}
