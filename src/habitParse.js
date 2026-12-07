// A habit in one line: "Read 20 pages every evening", "Gym mon wed fri 7am", "Call mum twice a week". Pure.
// habitParse(text, { skip }) -> { name, icon, schedule, goal?, part?, remind?, auto?, autoHours? }
// skip ('schedule' | 'time' | 'part' | 'goal' | 'auto') leaves those words in the name, unparsed (a chip tapped away).
// Weekdays and clock times are read by taskParse; nothing here re-implements them.
import { parseTask } from './taskParse.js'
import { GOAL_MAX, GOAL_MIN, UNIT_MAX } from './habitAmount.js'
import { partOf } from './habitGroups.js'
import { HABIT_COLORS } from './content.js'

export const NAME_MAX = 40
const ICONS = [[/\bread/i, '📚'], [/\brun/i, '🏃'], [/\bgym\b/i, '🏋️'], [/\bwater\b/i, '💧'], [/\bwalk/i, '🚶'], [/\bmeditat/i, '🧘'],
  [/\bjournal/i, '✍️'], [/\bstretch/i, '🌿'], [/\bsleep/i, '😴'], [/\bcall\b/i, '📞'], [/\bguitar/i, '🎸'], [/\bstud(?:y|ies|ying)\b/i, '📖'], [/\bvitamin/i, '💊']]
export const iconFor = name => ICONS.find(([re]) => re.test(name))?.[1] || '🌿'
/** the first colour no habit uses yet, else the next one round */
export const nextColor = (habits = [], colors = HABIT_COLORS) => colors.find(c => !habits.some(h => h.color === c)) || colors[habits.length % colors.length]

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, once: 1, twice: 2, thrice: 3 }
const COUNT = /\b(?:(once|twice|thrice)|(\d{1,2}|one|two|three|four|five|six|seven)\s*(?:x|times?|days?))\s*(?:(?:a|per|each|every|in a)\s+week|\/\s*week|weekly)\b/i
const WEEKLY = /\b(?:every\s+week|weekly)\b/i
const WORKDAYS = /\b(?:(?:on|every|each)\s+(?:the\s+)?)?(?:week ?days|weekday)\b/i
const WEEKENDS = /\b(?:(?:on|every|each|at)\s+(?:the\s+)?)?week ?ends?\b/i
const DAILY = /\b(?:every ?day|each day|daily)\b/i
const PART = /\b(?:(?:every|each|in the|at|on)\s+(morning|afternoon|evening|night)s?|(mornings|afternoons|evenings|nights|nightly))\b/i
const SLEEP_H = /\b(\d{1,2}(?:\.\d)?)\s*(?:hours?|hrs?|h)\b/i
const AMOUNT = /(?<![\p{L}\p{N}.:])(\d{1,3})\s*(\p{L}+)(\s+of(?=\s+\p{L}))?(?![\p{L}\p{N}])/gu
const NOT_UNIT = /^(?:a\.?m|p\.?m|m|mins?|minutes?|h|hrs?|hours?|s|secs?|seconds?|x|times?|days?|weeks?|months?|years?|st|nd|rd|th|k)$/i
// units that measure the thing rather than name it: "Read 20 pages" -> Read; "Do 20 pushups" keeps "pushups"
const MEASURE = /^(?:pages?|glass(?:es)?|cups?|bottles?|chapters?|kms?|miles?|laps?|sets?|reps?|servings?|portions?|lit(?:re|er)s?|l|ml|words?|lines?|pieces?)$/i

// a weekday word, read by taskParse's repeat rules ("every fri" -> Friday); null for anything else
const REF = new Date(2026, 0, 5, 12), dayCache = new Map()
function dayOf(w) {
  const k = w.toLowerCase().replace(/\.$/, '')
  if (!dayCache.has(k)) {
    const r = /^week/.test(k) ? null : parseTask(`every ${k}`, REF, { skip: ['date', 'time', 'tags', 'priority'] })
    dayCache.set(k, r && !r.title && r.repeat?.every === 'week' && !r.repeat.n && r.repeat.days.length === 1 ? r.repeat.days[0] : null)
  }
  return dayCache.get(k)
}
const weekday = w => dayOf(w) ?? (/s\.?$/i.test(w) ? dayOf(w.replace(/s\.?$/i, '')) : null)

/** "mon wed fri", "on tue, thu and sat", "every friday": two or more weekdays, or one after on/every/each */
function takeDayList(s) {
  const words = [...s.matchAll(/\p{L}+\.?/gu)], endOf = i => words[i].index + words[i][0].length
  for (let i = 0; i < words.length; i++) {
    const d = weekday(words[i][0])
    if (d == null) continue
    const days = [d]
    let end = i
    for (let j = i + 1; j < words.length && /^[\s,&/]*$/.test(s.slice(endOf(j - 1), words[j].index)); j++) {
      if (/^and$/i.test(words[j][0])) continue
      const x = weekday(words[j][0])
      if (x == null) break
      days.push(x); end = j
    }
    const pre = i > 0 && /^(?:on|every|each)$/i.test(words[i - 1][0]) && /^\s+$/.test(s.slice(endOf(i - 1), words[i].index))
    if (days.length < 2 && !pre) { i = end; continue }
    return { days: [...new Set(days)].sort(), s: s.slice(0, words[pre ? i - 1 : i].index) + ' ' + s.slice(endOf(end)) }
  }
  return null
}

export function habitParse(text, { skip = [] } = {}) {
  const on = k => !skip.includes(k)
  let s = ' ' + String(text || '').replace(/\s+/g, ' ') + ' '
  const out = { schedule: { type: 'daily' } }
  // blank the first match; fn returns false to reject it
  const take = (re, fn) => { let hit = false; s = s.replace(re, (...a) => { if (hit || fn(...a) === false) return a[0]; hit = true; return ' ' }); return hit }

  if (on('schedule')) {
    const weekly = count => { out.schedule = count >= 7 ? { type: 'daily' } : { type: 'weekly', count } }
    const days = d => { out.schedule = d.length === 7 ? { type: 'daily' } : { type: 'days', days: d } }
    const list = () => { const r = takeDayList(s); if (r) { s = r.s; days(r.days) } return !!r }
    void (take(COUNT, (m, word, num) => { const c = NUM[(word || num).toLowerCase()] ?? +num; if (!(c >= 1)) return false; weekly(c) })
      || take(WORKDAYS, () => days([1, 2, 3, 4, 5])) || take(WEEKENDS, () => days([0, 6])) || take(WEEKLY, () => weekly(1))
      || list() || take(DAILY, () => {}))
  }
  if (on('time')) {
    const r = parseTask(s, REF, { skip: ['date', 'repeat', 'priority', 'tags'] })
    if (r.time) { out.remind = r.time; s = ` ${r.title} ` }
  }
  if (on('part')) {
    take(PART, (m, a, b) => { const w = (a || b).toLowerCase(); out.part = /^night/.test(w) ? 'evening' : w.replace(/s$/, '') })
    if (out.remind && out.part && out.part !== 'morning' && out.remind < '12:00' && out.remind >= '01:00') out.remind = `${+out.remind.slice(0, 2) + 12}${out.remind.slice(2)}` // "every evening at 9"
    else if (out.remind && out.part === 'evening' && out.remind.startsWith('12')) out.remind = `00${out.remind.slice(2)}` // "every night at 12"
    if (out.remind && !out.part) out.part = partOf({ remind: out.remind })
  }
  if (on('auto') && /\bsleep/i.test(s)) take(SLEEP_H, (m, h) => { out.auto = 'sleep'; out.autoHours = Math.min(12, Math.max(4, Math.round(+h * 2) / 2)) })
  if (on('goal')) {
    s = s.replace(AMOUNT, (m, num, unit, of) => {
      const n = +num
      if (out.goal || NOT_UNIT.test(unit) || n < GOAL_MIN || n > GOAL_MAX || unit.length > UNIT_MAX) return m
      out.goal = { n, unit: unit.toLowerCase() }
      return MEASURE.test(unit) ? ' ' : ` ${unit}${of || ''}`
    })
  }
  if (on('auto') && !out.auto) {
    if (/\bmeditat/i.test(s)) out.auto = 'meditate'
    else if (/\bjournal/i.test(s)) out.auto = 'journal'
  }
  const name = s.replace(/\s+/g, ' ').trim().replace(/^[,.;:\-–&\s]+|[,;:\-–&\s]+$/g, '').replace(/\s+(?:by|at|on)$/i, '')
  return { name, icon: iconFor(name), ...out }
}

/** the habit to store: a part of day is kept only when the words add it (a reminder or tracking type already says it) */
/** a name that fits: cut at a word boundary, first letter capitalised */
export const clipName = n => {
  const c = n.length > NAME_MAX ? n.slice(0, NAME_MAX + 1).replace(/\s+\S*$/, '') || n.slice(0, NAME_MAX) : n
  return c.charAt(0).toUpperCase() + c.slice(1)
}

export function habitFrom(p, habits = []) {
  const part = p.part && p.part !== partOf({ name: p.name, remind: p.remind, auto: p.auto }) ? p.part : null
  return { name: clipName(p.name.trim()), icon: p.icon, color: nextColor(habits), schedule: p.schedule, goal: p.goal || null,
    remind: p.remind || null, part, auto: p.auto || null, autoHours: p.autoHours ?? null }
}
