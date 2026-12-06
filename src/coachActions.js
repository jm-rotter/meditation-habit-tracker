// Coach that does things: a message -> one-tap actions (add a task, habit or goal). Pure, no React.
// Rule mode (no model): classify() reads the words with the app's own parsers.
// AI mode: the model ends its reply with lines `ACTION {"type":"task","text":"call mum tomorrow 6pm"}`;
// parseActions() runs each text through the same parsers, so dates and rules never come from the model.
// Action: { type: 'task'|'habit'|'goal'|'edit', label, payload, weak?, text? } (weak = nothing matched; plain text as a task)
// 'edit' changes something that exists ("move gym to 6pm"): payload is a parseCommand() result, text the words it came from.
import { buildTask } from './taskParse.js'
import { splitPlan as splitLines } from './dayPlanParse.js'
import { parseGoalDetailed, describeRule } from './goalParse.js'
import { fmtDay, keyOf, repeatLabel } from './taskDates.js'
import { clock, parseCommand } from './command.js'

const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s)
const NON_LATIN = /[Ѐ-ӿ֐-ۿ぀-ヿ㐀-鿿가-힯豈-﫿]/ // same as ai.js wrongScript
const MAX = 140

// "can you", "please" and the like in front of a command
const POLITE = /^(?:(?:hey|ok|okay|so)[,\s]+)?(?:(?:can|could|would|will) you\s+|please\s+)+/i
// words that make it clearly a task
const LEAD = /^(?:remind me (?:to|that)|don'?t forget (?:to )?|i (?:need|have|must|should|gotta|got) to|i'?ve got to|(?:to-?do|task)\s*:|add (?:a )?task(?: to)?:?)\s*/i
const QUESTION = /\?\s*$|^(?:why|how|what|when|where|who|which|should|is|are|am|does|did|can i|could i|do i|do you)\b/i
const CHAT = /^(?:hi|hello|hey|yo|thanks|thank you|thx|ok|okay|cool|nice|great|bye|good (?:morning|night|evening|afternoon))\b[\s!.,]*$|^(?:i feel|i'?m feeling|i am feeling|i'?m so|i am so|i'?m (?:tired|sad|stressed|anxious|bored|happy|fine)|i am (?:tired|sad|stressed|anxious|bored|happy|fine))\b/i

// habits: "every day/morning", "daily", "I want to … more"
const PART = /\b(?:every|each)\s+(morning|afternoon|evening|night)s?\b/i
const FREQ = /\b(?:every ?day|each day|daily|nightly|every (?:morning|afternoon|evening|night)s?|each (?:morning|afternoon|evening|night))\b/i
const MORE = /^(?:i\s*(?:'d|would)\s+like|i\s+(?:want|wanna|need|plan|hope)|i'?m going|i am going)\s+to\s+(.+?)\s+more(?:\s+often)?[\s.!]*$/i
const WANT = /^(?:i\s*(?:'d|would)\s+like to|i\s+(?:want|wanna|need|plan|hope|will) to|i'?ll|i will|i'?m going to|try to|start(?: to)?)\s+/i
const PART_WORDS = { morning: 'in the morning', afternoon: 'in the afternoon', evening: 'in the evening', night: 'at night' }
const ICONS = [[/meditat|breath|mindful/i, '🧘'], [/read|book/i, '📖'], [/walk|steps/i, '🚶'], [/run|jog/i, '🏃'], [/water|drink/i, '💧'],
  [/journal|write|diary/i, '✍️'], [/stretch|yoga/i, '🤸'], [/gym|work ?out|exercise|lift|push-?ups/i, '💪'], [/sleep|bed/i, '😴'],
  [/study|learn|practi[cs]e|language/i, '🎓'], [/floss|teeth/i, '🦷'], [/cook|vegg?|fruit|eat/i, '🥗'], [/pray|gratitude|grateful/i, '🙏']]
const iconFor = name => ICONS.find(([re]) => re.test(name))?.[1] || '🌱'

/** a task action from one line; weak when nothing beyond a title was understood */
function taskAction(text, now, sure = false) {
  const lead = LEAD.test(text)
  const t = buildTask(text.replace(LEAD, ''), {}, now)
  const title = cap(t.title.slice(0, MAX).trim())
  if (!title || !/\p{L}/u.test(title)) return null
  const a = { type: 'task', payload: { ...t, title } }
  if (!sure && !lead && !t.due && !t.time && !t.repeat && !t.tags.length && !t.urgent && !t.important) a.weak = true
  return a
}

/** a habit action; without force the text must say how often ("every morning", "daily", "want to … more") */
function habitAction(text, now, { force = false } = {}) {
  const more = text.match(MORE)
  if (!force && !more && !FREQ.test(text)) return null
  const part = text.match(PART)?.[1]?.toLowerCase()
  const s = buildTask((more ? more[1] : text).replace(PART, ' ').replace(WANT, '').replace(/\s+more(?:\s+often)?\b/i, ' '), {}, now)
    .title.replace(FREQ, ' ').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim()
  if (!s || !/\p{L}/u.test(s)) return null
  const name = cap(`${s}${part ? ` ${PART_WORDS[part]}` : ''}`).slice(0, 60)
  return { type: 'habit', payload: { name, icon: iconFor(s), color: '#a78bfa', auto: null, schedule: { type: 'daily' } } }
}

/** "less TikTok", "cut down on YouTube": a 30-minute daily limit, only for apps the goal parser recognises */
const LESS = /^(?:i\s+(?:want|need) to\s+)?(?:(?:use|spend|scroll)\s+)?(?:less|fewer|cut (?:down|back) on|reduce|limit)\s+(?:time on\s+)?(.+?)[\s.!]*$/i
function goalAction(text, apps) {
  let { rule } = parseGoalDetailed(text, apps)
  if (!rule || rule.kind === 'habit') {
    const m = text.match(LESS)
    rule = null
    if (m && parseGoalDetailed(`no ${m[1]}`, apps).rule?.kind === 'appLimit') {
      const r = parseGoalDetailed(`under 30m of ${m[1]}`, apps).rule
      if (r?.kind === 'appLimit') rule = { ...r, text }
    }
  }
  return rule && rule.kind !== 'habit' ? { type: 'goal', payload: { text: rule.text, rule } } : null
}

/** an edit of an existing task, habit or goal; dates and targets come from parseCommand, never from the model */
function editAction(text, { tasks, habits, goals, now }) {
  const cmd = parseCommand(text, { tasks, habits, goals, now })
  return cmd ? { type: 'edit', text, payload: cmd } : null
}

/** an edit card tapped later: its words read again against today's data, or null when they no longer point at
 *  the same item (gone, already done, renamed). The stored patch is a snapshot and is never applied. */
export function freshEdit(a, { tasks, habits, goals, now = new Date() } = {}) {
  const cmd = parseCommand(a.text, { tasks, habits, goals, now })
  return cmd && cmd.target.id === a.payload.target.id ? cmd : null
}

/** the button text for an action, worked out again from its payload (so a stored "tomorrow" stays right) */
export function labelOf(a, now = new Date()) {
  const p = a?.payload
  if (!p) return ''
  if (a.type === 'task') {
    const when = [p.due ? fmtDay(p.due, keyOf(now)) : '', p.time ? clock(p.time) : ''].filter(Boolean).join(' ')
    return ['Add task: ' + p.title, when, p.repeat ? repeatLabel(p.repeat) : ''].filter(Boolean).join(' · ')
  }
  if (a.type === 'habit') return `Add habit: ${p.name} · Daily`
  if (a.type === 'goal') return `Add goal: ${describeRule(p.rule)}`
  if (a.type === 'edit') return p.label || ''
  return ''
}
const withLabel = (a, now) => (a ? { ...a, label: labelOf(a, now) } : null)

/** what a message asks for, best first: [] for questions, chat and noise */
export function classify(text, { apps, now = new Date(), tasks, habits, goals } = {}) {
  const data = { tasks, habits, goals, now }
  const lines = splitLines(text)
  if (!lines.length) return []
  if (lines.length > 1) return lines.map(l => withLabel(editAction(l, data) || taskAction(l, now, true), now)).filter(Boolean).slice(0, 20)
  const s = lines[0].replace(POLITE, '')
  if (!/\p{L}/u.test(s)) return []
  const e = editAction(s, data)
  if (e) return [withLabel(e, now)]
  if (LEAD.test(s)) return [withLabel(taskAction(s.replace(/\?\s*$/, ''), now), now)].filter(Boolean)
  if (QUESTION.test(s)) return []
  const a = goalAction(s, apps) || habitAction(s, now)
  if (a) return [withLabel(a, now)]
  const t = taskAction(s, now)
  if (!t || (t.weak && CHAT.test(s))) return []
  return [withLabel(t, now)]
}

// ---- AI mode ----
export const ACTION_RULES = `If the user asks you to add, remind, track, start, stop or change something, first answer in one or two short sentences, then add one line per thing to set up, exactly like:
ACTION {"type":"task","text":"call mum tomorrow 6pm"}
ACTION {"type":"habit","text":"meditate every morning"}
ACTION {"type":"goal","text":"under 1h of YouTube a day"}
ACTION {"type":"edit","text":"move gym to 6pm"}
"edit" changes something the user already has: move, done, delete, rest, pause, resume or rename it, like "done dentist" or "pause reading for 3 days". "task" is a one-off or repeating to-do (keep the user's date and time words), "habit" is something to do daily, "goal" is a limit on phone or app use, a bedtime or a wake-up time. "text" is short, in English, in the user's own words. At most 3 ACTION lines. If nothing needs setting up, write no ACTION lines.`

// a line the model meant as an action: "ACTION {…}", "- action: {…}"
const ACT_LINE = /^\s*(?:[-*•]\s*)?(action)\b\s*:?\s*(.*)$/i
const isActLine = l => { const m = l.match(ACT_LINE); return !!m && (m[1] === 'ACTION' || /^[{[]/.test(m[2])) }

/** action cards from a model reply; anything malformed, unknown or in the wrong script is skipped */
export function parseActions(reply, { apps, now = new Date(), tasks, habits, goals } = {}) {
  const out = [], seen = new Set()
  for (const line of String(reply ?? '').split(/\r?\n/)) {
    if (!isActLine(line)) continue
    let o
    try { o = JSON.parse(line.match(ACT_LINE)[2]) } catch { continue }
    if (!o || typeof o !== 'object' || Array.isArray(o)) continue
    const text = typeof o.text === 'string' ? o.text : typeof o.title === 'string' ? o.title : ''
    if (!text.trim() || NON_LATIN.test(text)) continue
    const t = text.trim().slice(0, 200)
    const a = o.type === 'task' ? taskAction(t, now, true) : o.type === 'habit' ? habitAction(t, now, { force: true }) : o.type === 'goal' ? goalAction(t, apps) : o.type === 'edit' ? editAction(t, { tasks, habits, goals, now }) : null
    const la = withLabel(a, now)
    if (!la || seen.has(la.label.toLowerCase())) continue
    seen.add(la.label.toLowerCase()); out.push(la)
    if (out.length >= 5) break
  }
  return out
}

/** the reply as the person should see it: no ACTION lines, not even half-streamed ones */
export function stripActions(reply) {
  const lines = String(reply ?? '').split(/\r?\n/).filter(l => !isActLine(l))
  const last = lines[lines.length - 1]?.replace(/^\s*[-*•]\s*/, '').trim()
  if (last && 'ACTION'.startsWith(last)) lines.pop() // "ACT" while streaming
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
