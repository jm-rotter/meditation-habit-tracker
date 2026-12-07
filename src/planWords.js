// "Plan my day in words", the on-device model's turn (pure, no React). Rules first (dayPlanParse.js): the model
// may only refine the same things, said in the same words, with a time or part of the day and a length. Any
// junk, partial, invented, overlapping or slow reply is dropped, and the rule plan stays.
import { parseDayPlan, parseItem, matchTask } from './dayPlanParse.js'
import { dateOf, dayFor, keyOf, plusDays } from './taskDates.js'
import { PARTS as WINDOW } from './dumpPlan.js'

const pad = n => String(n).padStart(2, '0')
const toMin = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PARTS = { first: 'first', morning: 'morning', lunch: 'lunch', afternoon: 'afternoon', evening: 'evening', night: 'evening', tonight: 'evening', bed: 'bed', bedtime: 'bed' }
const ANY = new Set(['', '-', 'any', 'anytime', 'any time', 'none', 'flexible'])
const words = s => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const STOP = new Set(['the', 'a', 'an', 'my', 'to', 'for', 'of', 'and', 'at', 'in', 'on', 'with', 'go', 'do'])
const core = s => { const w = words(s), c = w.filter(x => !STOP.has(x)); return c.length ? c : w }

/** before noon, with nothing timed today yet: the Today add field invites the whole day */
export function morningPlan(tasks = [], now = new Date()) {
  const today = keyOf(now)
  return now.getHours() < 12 && !tasks.some(t => !t.done && t.time && dayFor(t) === today)
}

/** { system, prompt, temperature, maxChars }: one line per thing, "title | HH:MM or part | minutes" */
export function aiPrompt(text, { now = new Date(), day = keyOf(now) } = {}) {
  const clock = `It is ${WEEKDAYS[now.getDay()]} ${pad(now.getHours())}:${pad(now.getMinutes())}.`
  const plan = day === keyOf(now) ? 'Plan the rest of today.' : `Plan ${day === plusDays(keyOf(now), 1) ? 'tomorrow, ' : ''}${WEEKDAYS[dateOf(day).getDay()]}.`
  return {
    system: 'You turn what someone says about their day into a plan. Reply with plan lines only.',
    prompt: `${clock} ${plan}
Write one line for each thing I mention, in a good order, exactly like this: title | time | minutes
title: the thing in my own words, short, without filler like "I need to" or "maybe".
time: HH:MM in 24-hour time if I said or implied one, else first, morning, lunch, afternoon, evening or bed.
minutes: how long it takes, from 5 to 240.
Never add anything I did not mention. No other text.
Example for "gym at 7 and call mum after lunch":
Gym | 07:00 | 60
Call mum | afternoon | 15

What I said: ${text}`,
    temperature: 0.2, maxChars: 600,
  }
}

/** the model's lines -> [{ title, at, part, dur }], or null when any line is junk, cut off or not in your words */
export function parseAiLines(reply, text) {
  const said = new Set(words(text)), out = []
  for (const raw of String(reply ?? '').split(/\r?\n/)) {
    if (!raw.includes('|')) continue // a preamble ("Here is your plan:")
    const f = raw.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s*/, '').split('|').map(x => x.trim())
    if (f.length !== 3) return null
    const [title, when, len] = f
    if (!title || title.length > 60 || !words(title).every(w => said.has(w))) return null
    let at = null, part = null
    const t = when.match(/^(\d{1,2}):(\d{2})$/), p = when.toLowerCase()
    if (t) {
      const m = +t[1] * 60 + +t[2]
      if (+t[2] > 59 || m < 5 * 60 || m > 23 * 60 + 30) return null
      at = `${pad(+t[1])}:${t[2]}`
    } else if (PARTS[p]) part = PARTS[p]
    else if (!ANY.has(p)) return null
    const d = len.match(/^(\d{1,3})\s*(?:m|mins?|minutes?)?$/i)
    if (!d || +d[1] < 5 || +d[1] > 240) return null
    out.push({ title, at, part, dur: +d[1] })
  }
  return out.length ? out : null
}

// the part of the day a time falls in, for a time that has already gone
const partOf = m => (m < 9 * 60 ? 'first' : m < 12 * 60 ? 'morning' : m < 13 * 60 ? 'lunch' : m < 17 * 60 ? 'afternoon' : m < 21 * 60 ? 'evening' : 'bed')

/**
 * aiItems(text, { generate, now, day, tasks, timeout = 8000, stop }) -> day-plan items like parseDayPlan's
 * (keys a0, a1, …) or null. The model's lines are matched one to one with the rule plan's things: your typed
 * times, lengths, parts, dates and tags win; it may only add a time, a part or a length, and reorder.
 */
export async function aiItems(text, { generate, now = new Date(), day = keyOf(now), tasks = [], timeout = 8000, stop } = {}) {
  const rule = parseDayPlan(text, { now })
  if (!rule.length || !generate) return null
  let timer, reply
  try {
    reply = await Promise.race([
      generate(aiPrompt(text, { now, day })),
      new Promise(r => { timer = setTimeout(() => { stop?.(); r(null) }, timeout) }),
    ])
  } catch { return null } finally { clearTimeout(timer) }
  const lines = parseAiLines(reply, text)
  if (!lines || lines.length !== rule.length) return null

  // each line names exactly one of your things
  const left = new Set(rule.map((_, i) => i)), pairs = []
  for (const l of lines) {
    const a = core(l.title)
    let best = -1, score = 0
    for (const i of left) { const b = core(rule[i].title), n = a.filter(w => b.includes(w)).length; if (n > score) { best = i; score = n } }
    if (best < 0) return null
    left.delete(best); pairs.push([l, rule[best]])
  }

  const nowMin = day === keyOf(now) ? now.getHours() * 60 + now.getMinutes() : -1, used = new Set()
  const out = pairs.map(([l, r], i) => {
    let at = r.at, part = r.part
    // the model's time only lands inside a part of the day you typed ("before lunch" is never 07:00)
    const fits = l.at && (!r.part || (toMin(l.at) >= WINDOW[r.part][0] * 60 && toMin(l.at) < WINDOW[r.part][1] * 60))
    if (!at && fits && ((r.due && r.due !== day) || toMin(l.at) >= nowMin)) { at = l.at; part = null }
    else if (!at && l.at) part = part ?? partOf(toMin(l.at))
    else if (!at) part = part ?? l.part
    const it = { ...r, key: 'a' + i, title: parseItem(l.title, now).title || r.title, at, part, dur: r.dur ?? l.dur }
    if (at) delete it.till
    const t = matchTask(r.title, tasks, used)
    if (t) { used.add(t.id); it.title = t.title; it.taskId = t.id }
    return it
  })

  // timed things on this day must not overlap each other
  const span = out.filter(i => i.at && !(i.due && i.due !== day)).map(i => [toMin(i.at), toMin(i.at) + i.dur]).sort((a, b) => a[0] - b[0])
  return span.some((s, i) => i && s[0] < span[i - 1][1]) ? null : out
}
