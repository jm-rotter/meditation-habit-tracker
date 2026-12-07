// Change things in words (pure, no React): "move gym to 6pm", "done dentist", "pause meditate for 3 days".
// parseCommand(text, { tasks, habits, goals, today, now }) -> { kind, target: { type, id, title }, patch, label, toast } | null
// kinds: move (tasks: day/time; habits: reminder time), done, delete (patch null), rest, pause, resume, rename.
// The target is the one item whose title holds every word typed (word prefixes and plurals count): an exact title,
// else the only partial match; a tie or no match is null, so the text is added as a new task instead.
// Dates and times come from taskParse.js, day moves from moveDay.js, so a command never invents its own rules.
import { parseTask } from './taskParse.js'
import { dayFor, fmtDay, keyOf, plusDays, rollForward } from './taskDates.js'
import { movePatch } from './moveDay.js'
import { fullPatch, goalOf } from './habitAmount.js'

const pad = n => String(n).padStart(2, '0')
/** '18:00' -> '6:00pm' */
export const clock = hm => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${pad(m)}${h < 12 ? 'am' : 'pm'}` }

const POLITE = /^(?:(?:hey|ok|okay|so)[,\s]+)?(?:(?:can|could|would|will) you\s+|please\s+)+/i
const MOVE = /^(?:move|push|reschedule|shift|change)\s+(.+)$/i
const POSTPONE = /^(?:postpone|delay|push back)\s+(.+)$/i
const DONE = /^(?:done(?:\s+with)?|finished|did|completed|(?:ticked?|checked?)\s+off)\s+(.+?)(?:\s+today)?$/i
const MARK = /^mark\s+(.+?)\s+(?:as\s+)?(?:done|complete|completed|finished)(?:\s+today)?$/i
const DELETE = /^(?:delete|remove|drop|cancel|scrap|bin|trash)\s+(.+)$/i
const REST = /^(?:rest|skip)\s+(.+?)(?:\s+(?:today|tonight))?$/i
const PAUSE = /^pause\s+(.+?)(?:\s+for\s+(a|an|one|two|three|four|five|six|seven|\d{1,2})\s+(day|week)s?)?$/i
const RESUME = /^(?:resume|unpause|restart)\s+(.+)$/i
const RENAME = /^rename\s+(.+)$/i
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }

const STOP = new Set(['the', 'my', 'a', 'an', 'task', 'habit', 'goal', 'todo'])
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(w => w && !STOP.has(w))
const same = (q, w) => w === q || w === q + 's' || q === w + 's' || (q.length >= 3 && w.startsWith(q))

/** the one candidate every typed word points at; an exact title wins, else the only partial one; a tie is null */
function best(query, cands) {
  const q = words(query)
  if (!q.length) return null
  const scored = []
  for (const c of cands) {
    const tw = words(c.title)
    if (!tw.length || !q.every(x => tw.some(w => same(x, w)))) continue
    scored.push([q.join(' ') === tw.join(' '), c])
  }
  const exact = scored.filter(x => x[0]), pool = exact.length ? exact : scored
  return pool.length === 1 ? pool[0][1] : null
}

const cap = s => s[0].toUpperCase() + s.slice(1)
const dayWord = (k, today) => { const w = fmtDay(k, today); return /^(Today|Tomorrow)$/.test(w) ? w.toLowerCase() : w }
const PAST = { move: 'Moved', delete: 'Deleted', rest: 'Rested', pause: 'Paused', resume: 'Resumed', rename: 'Renamed' }

/** "6pm", "friday", "tomorrow 9am" -> parsed { due, time, explicit (a day was said) } when the words are only that */
function whenOf(s, now) {
  s = s.trim()
  s = s.replace(/^((?:(?:today|tonight|tomorrow|mon|tue|wed|thu|fri|sat|sun)\w*\s+)?)(\d{1,2})$/i, '$1at $2') // "7", "tomorrow 7"
  const p = parseTask(s, now)
  if (p.title || p.repeat || p.tags.length || p.urgent || p.important || (!p.due && !p.time)) return null
  return { ...p, explicit: !!parseTask(s, now, { skip: ['time'] }).due }
}

/** a task: day moves via movePatch; a time also sets the day it belongs to (a future plan day stays) */
function moveTask(c, when, today, now) {
  const t = c.item, nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  let p = whenOf(when, now)
  if (!p) return null
  const bare = when.trim().match(/^(?:at\s+)?(\d{1,2})$/)
  if (bare && p.time < '12:00' && p.due !== today && +bare[1] < 12 && `${pad(+bare[1] + 12)}:00` > nowHM) p = whenOf(`${bare[1]}pm`, now) // "7" at 10am is 7pm
  const cur = dayFor(t)
  const day = p.time && !p.explicit && cur && cur > today ? cur : p.due
  const patch = !p.time ? movePatch(t, day, today) : !t.due || t.due <= day ? { due: day, today: null, time: p.time } : { today: day, time: p.time }
  const at = p.time ? clock(p.time) : ''
  const full = [dayWord(day, today), at].filter(Boolean).join(' ')
  const said = [p.explicit || !p.time || day !== today ? dayWord(day, today) : '', at].filter(Boolean).join(' ')
  return { patch, label: `Move “${c.title}” to ${full}`, toast: `Moved ${c.title} to ${said}` }
}

/** a habit: only a time, which becomes its reminder (and its part of the day, if one was set) */
function moveHabit(c, when, now) {
  const p = whenOf(when, now)
  if (!p?.time || p.explicit) return null
  const h = c.item, hr = +p.time.slice(0, 2)
  const patch = { remind: p.time, ...(h.part && h.part !== 'any' ? { part: hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening' } : {}) }
  return { patch, label: `Move “${c.title}” to ${clock(p.time)}`, toast: `Moved ${c.title} to ${clock(p.time)}` }
}

const mk = (kind, c, patch, label, toast) => ({ kind, target: { type: c.type, id: c.item.id, title: c.title }, patch, label, toast: toast || `${PAST[kind]} ${c.title}` })

/** "<target> to <rest>" at every " to " / " at ", first fit wins ("move go to gym to 6pm") */
function splits(s) {
  const out = [], re = /\s+(?:to|at|until|till)\s+/gi
  let m
  while ((m = re.exec(s))) out.push([s.slice(0, m.index), s.slice(m.index + m[0].length)])
  return out
}

export function parseCommand(text, { tasks = [], habits = [], goals = [], today, now = new Date() } = {}) {
  const s = String(text ?? '').trim().replace(POLITE, '').replace(/[\s,]*(?:please)?[.!?\s]*$/i, '').trim()
  if (!s) return null
  today = today || keyOf(now)
  // "Cancel Netflix" typed again is a new task, not a delete of the old one: a title that is the whole text is
  // never a target, nor (for the commands without a "to") a title that starts with the verb itself
  const typed = words(s), other = c => words(c.title).join(' ') !== typed.join(' ')
  const notVerb = cs => cs.filter(c => words(c.title)[0] !== typed[0])
  const open = tasks.filter(t => !t.done).map(item => ({ type: 'task', item, title: item.title })).filter(other)
  const hab = habits.map(item => ({ type: 'habit', item, title: item.name })).filter(other)
  const gl = goals.map(item => ({ type: 'goal', item, title: item.text })).filter(other)
  const paused = h => !!h.pausedUntil && h.pausedUntil >= today
  const nowMin = now.getHours() * 60 + now.getMinutes()
  let m

  if ((m = s.match(POSTPONE))) {
    const c = best(m[1], notVerb(open))
    return c && mk('move', c, movePatch(c.item, plusDays(today, 1), today), `Move “${c.title}” to tomorrow`, `Moved ${c.title} to tomorrow`)
  }
  if ((m = s.match(MOVE))) {
    for (const [what, when] of splits(m[1])) {
      const tc = best(what, open), hc = best(what, hab)
      const r = tc && !hc ? moveTask(tc, when, today, now) : hc && !tc ? moveHabit(hc, when, now) : null
      if (r) return mk('move', tc || hc, r.patch, r.label, r.toast)
    }
    return null
  }
  if ((m = s.match(MARK) || s.match(DONE))) {
    const c = best(m[1], notVerb([...open, ...hab.filter(x => !x.item.done?.[today])]))
    if (!c) return null
    if (c.type === 'task') return mk('done', c, c.item.repeat ? rollForward(c.item, now.getTime()) : { done: true, doneAt: now.getTime() }, `Mark “${c.title}” done`, `${c.title} done`)
    const h = c.item, { [today]: _, ...skip } = h.skip || {}
    const patch = goalOf(h) ? fullPatch(h, today, true, { today, nowMin }) : { done: { ...h.done, [today]: true }, at: { ...h.at, [today]: nowMin } }
    return mk('done', c, h.skip?.[today] ? { ...patch, skip } : patch, `Mark “${c.title}” done today`, `${c.title} done`)
  }
  if ((m = s.match(DELETE))) {
    const c = best(m[1], notVerb([...open, ...hab, ...gl]))
    return c && mk('delete', c, null, c.type === 'goal' ? `Delete goal “${c.title}”` : `Delete “${c.title}”`)
  }
  if ((m = s.match(REST))) {
    const c = best(m[1], notVerb(hab.filter(x => !x.item.done?.[today] && !x.item.skip?.[today] && !paused(x.item))))
    return c && mk('rest', c, { skip: { ...c.item.skip, [today]: true } }, `Rest “${c.title}” today`, `Rested ${c.title} today`)
  }
  if ((m = s.match(PAUSE))) {
    const c = best(m[1], notVerb([...hab.filter(x => !paused(x.item)), ...gl.filter(x => !x.item.paused)]))
    if (!c) return null
    if (c.type === 'goal') return mk('pause', c, { paused: true }, `Pause goal “${c.title}”`)
    const n = m[2] ? NUM[m[2].toLowerCase()] ?? +m[2] : 1, unit = m[3]?.toLowerCase() || 'week'
    if (!(n >= 1)) return null
    const span = n === 1 ? `a ${unit}` : `${n} ${unit}s`
    return mk('pause', c, { pausedFrom: today, pausedUntil: plusDays(today, n * (unit === 'week' ? 7 : 1) - 1) }, `Pause “${c.title}” for ${span}`, `Paused ${c.title} for ${span}`)
  }
  if ((m = s.match(RESUME))) {
    const c = best(m[1], notVerb([...hab.filter(x => paused(x.item)), ...gl.filter(x => x.item.paused)]))
    return c && mk('resume', c, c.type === 'goal' ? { paused: false } : { pausedFrom: null, pausedUntil: null }, c.type === 'goal' ? `Resume goal “${c.title}”` : `Resume “${c.title}”`)
  }
  if ((m = s.match(RENAME))) {
    for (const [what, name] of splits(m[1])) {
      const c = best(what, [...open, ...hab]), title = name.trim().slice(0, 200)
      if (c && title) return mk('rename', c, c.type === 'task' ? { title: cap(title) } : { name: cap(title) }, `Rename “${c.title}” to “${cap(title)}”`, `Renamed to ${cap(title)}`)
    }
  }
  return null
}
