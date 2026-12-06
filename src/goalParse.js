// Goals in plain language: one sentence -> a rule the app can track from usage data, sleep or habits.
// Pure, no imports. Rule: { kind, apps, pkgs, missing, minutes, before, after, days, text, name?, part? }
//   kind: 'appLimit' | 'appWindow' | 'phoneDown' | 'wake' | 'sleep' | 'habit'
//   apps: display names ([] = the whole phone), pkgs: resolved packages, missing: names not found yet
//   before/after: 'HH:MM' (24h), days: [0-6] (0 = Sunday) or null for every day

export const WEEKDAYS = [1, 2, 3, 4, 5]
const DAY3 = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const normName = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

// how people type app names -> what the app is usually labelled, plus package hints for odd labels
const ALIAS = { insta: ['instagram'], ig: ['instagram'], yt: ['youtube'], fb: ['facebook'], twitter: ['x'], x: ['twitter'], snap: ['snapchat'], pokemon: ['pokemongo'] }
const PKG = {
  tiktok: /musically|ugc\.trill|tiktok/, youtube: /google\.android\.youtube$/, instagram: /instagram/, x: /twitter|^com\.x\./,
  twitter: /twitter|^com\.x\./, facebook: /facebook\.(katana|lite)/, reddit: /reddit/, snapchat: /snapchat/, netflix: /netflix/,
}
const DISPLAY = {
  youtube: 'YouTube', yt: 'YouTube', tiktok: 'TikTok', linkedin: 'LinkedIn', whatsapp: 'WhatsApp', bereal: 'BeReal', x: 'X',
  ig: 'Instagram', insta: 'Instagram', fb: 'Facebook', pokemongo: 'Pokémon GO', primevideo: 'Prime Video', candycrush: 'Candy Crush',
}
const KNOWN = new Set(['instagram', 'youtube', 'tiktok', 'facebook', 'x', 'twitter', 'reddit', 'snapchat', 'whatsapp', 'netflix', 'twitch',
  'pinterest', 'linkedin', 'threads', 'discord', 'telegram', 'spotify', 'chrome', 'candycrush', 'roblox', 'pokemongo', 'tinder', 'bereal',
  'tumblr', 'messenger', 'gmail', 'primevideo', 'disney', 'hulu', 'duolingo', 'amazon', 'news', 'games', 'email', ...Object.keys(ALIAS)])
// things people want to cut that a phone can't see
const NON_APP = /\b(coffee|caffeine|sugar|sweets|snacks?|alcohol|beer|wine|drinks?|drinking|smoking|cigarettes?|vaping|meat|junk food|food|eating|carbs|soda|chocolate|naps?)\b/i
// app categories (phone.js CATS) people name instead of apps
const CATEGORY = {
  social: ['Social', 'Social media'], socialmedia: ['Social', 'Social media'], socialapps: ['Social', 'Social media'], socials: ['Social', 'Social media'],
  games: ['Games', 'Games'], gaming: ['Games', 'Games'], video: ['Video', 'Video apps'], videos: ['Video', 'Video apps'], videoapps: ['Video', 'Video apps'],
  streaming: ['Video', 'Video apps'], shopping: ['Shopping', 'Shopping apps'], messaging: ['Messaging', 'Messaging'], chat: ['Messaging', 'Messaging'],
}
const CAT_LABELS = new Set(Object.values(CATEGORY).map(c => c[1]))
const PHONE = /^(?:my |the |any )?(?:phones?|screens?|screen ?time|devices?|smartphone|mobile)$/i

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** names -> installed packages, via usage app labels (fuzzy, case- and accent-insensitive) */
export function resolveApps(names, apps = {}) {
  const list = Object.entries(apps || {}).map(([pkg, m]) => ({ pkg, n: normName(m?.label || pkg) }))
  const pkgs = [], missing = []
  for (const name of names || []) {
    const n = normName(name), cands = [n, ...(ALIAS[n] || [])]
    const tiers = [
      a => cands.includes(a.n),
      a => cands.some(c => PKG[c]?.test(a.pkg)),
      a => n.length >= 4 && a.n.startsWith(n),
      a => n.length >= 5 && a.n.length >= 4 && lev(n, a.n) <= (n.length >= 8 ? 2 : 1),
    ]
    let hit = []
    for (const t of tiers) { hit = list.filter(t); if (hit.length) break }
    if (hit.length) hit.forEach(a => { if (!pkgs.includes(a.pkg)) pkgs.push(a.pkg) })
    else missing.push(name)
  }
  return { pkgs, missing }
}

// ---- small parsers ----
const T = '(noon|midnight|\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm|a\\.m\\.?|p\\.m\\.?)?)'
const pad = n => String(n).padStart(2, '0')
/** '10:30pm' -> '22:30'. hint decides bare hours: 'pm' (evenings: 10 -> 22:00), 'day' (3 -> 15:00), 'am' (as typed) */
export function parseTime(str, hint = 'am') {
  const s = String(str).trim().toLowerCase()
  if (s === 'noon') return '12:00'
  if (s === 'midnight') return '00:00'
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(a|p)?/)
  if (!m) return null
  let h = +m[1]; const min = +(m[2] || 0)
  if (h > 23 || min > 59) return null
  if (m[3] === 'p' && h < 12) h += 12
  else if (m[3] === 'a' && h === 12) h = 0
  else if (!m[3] && hint === 'pm') { if (h === 12) h = 0; else if (h >= 5 && h < 12) h += 12 }
  else if (!m[3] && hint === 'day' && h > 0 && h < 5) h += 12
  return `${pad(h)}:${pad(min)}`
}

const DUR = /(half an hour|an hour|(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?![a-z])(?:\s*(?:and\s*)?(\d{1,2})\s*(?:minutes?|mins?|m)?(?![a-z\d]))?|(\d+)\s*(?:minutes?|mins?|m)(?![a-z]))/i
function takeDuration(s) {
  const m = s.match(DUR)
  if (!m) return { minutes: null, s }
  const minutes = /^half/i.test(m[1]) ? 30 : /^an/i.test(m[1]) ? 60 : m[2] ? Math.round(+m[2] * 60 + +(m[3] || 0)) : +m[4]
  return { minutes, s: s.replace(m[0], ' ') }
}

function takeDays(s) {
  const grab = (re, days) => { const m = s.match(re); return m ? { days, s: s.replace(m[0], ' ') } : null }
  const r = grab(/\b(?:on |every |each |during )?(?:the )?week ?days?\b/i, WEEKDAYS) || grab(/\b(?:on |every |each |at )?(?:the )?week ?ends?\b/i, [0, 6])
    || grab(/\b(?:on |every |each )?(?:week ?nights?|school ?nights?)\b/i, [0, 1, 2, 3, 4])
  if (r) return r
  const D = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?'
  const m = s.match(new RegExp(`\\b(?:on|every)\\s+(${D}(?:\\s*(?:,|and|&|or|/)\\s*${D})*)`, 'i'))
  if (m) {
    const days = [...new Set(m[1].toLowerCase().match(/(sun|mon|tue|wed|thu|fri|sat)/g).map(x => DAY3[x]))].sort()
    return { days, s: s.replace(m[0], ' ') }
  }
  return { days: null, s }
}

const clean = s => s.replace(/[.!;]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')
const FILLER = /\b(?:i want to|i'd like to|i will|i'll|try to|want to|goal:?|to|of|on|in|for|with|using|use|open|opening|check|checking|scroll|scrolling|touch|look at|go on|spend|spent|time on|the|my|any|a|an|app|apps|at all)\b/gi

/** the app part of what's left: display names ([] = whole phone), or null with why it isn't one */
function subject(rest) {
  const s = clean(rest.replace(FILLER, ' '))
  if (!s) return { apps: null, why: 'empty' }
  if (PHONE.test(s)) return { apps: [] }
  if (NON_APP.test(s)) return { apps: null, why: 'nonapp' }
  const parts = s.split(/\s*(?:,|\band\b|&|\bor\b|\+)\s*/i).filter(Boolean)
  if (!parts.length) return { apps: null, why: 'empty' }
  if (parts.some(p => p.split(' ').length > 3)) return { apps: null, why: 'long' }
  const cats = parts.map(p => CATEGORY[normName(p)]?.[0]).filter(Boolean)
  return { apps: parts.map(p => CATEGORY[normName(p)]?.[1] || display(p)), ...(cats.length ? { cats } : {}) }
}
function display(name) {
  const n = normName(name)
  if (DISPLAY[n]) return DISPLAY[n]
  return name === name.toLowerCase() ? name.replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : name
}
const known = apps => apps.length === 0 || apps.every(a => KNOWN.has(normName(a)) || CAT_LABELS.has(a))

const HABIT_VERB = /^(meditate|read|walk|run|jog|journal|exercise|stretch|drink|floss|work ?out|pray|study|practi[cs]e|write|yoga|gym|swim|cook|clean|learn|plan|reflect|breathe|cycle|bike|lift|call|eat|go)\b/i
const PART = /\b(?:every|each|in the|at)\s+(morning|afternoon|evening|night)s?\b|\b(mornings|evenings|nights)\b/i
const FREQ = /\b(?:every ?day|each day|a day|per day|daily|a night|per night|nightly|every night)\b|\/\s*day\b/gi
const NEG = /\b(no|not|don't|dont|do not|never|avoid|stay off|zero|quit|skip|without|stop)\b/i
const LIMIT_WORDS = /\b(?:under|less than|fewer than|below|max(?:imum)?|at most|no more than|not more than|up to|only|limit(?:ed)?|cap(?:ped)?|keep|stay)\b|</gi
const HAS_LIMIT = /\b(under|less than|fewer than|below|max|maximum|at most|no more than|not more than|up to|only|limit|cap)\b|</i

const fail = reason => ({ rule: null, reason })
const TIP = 'Try “no Instagram before 11am”, “under 1h of YouTube”, “phone down by 10:30pm” or “sleep 8 hours”.'
function whyNot(why) {
  if (why === 'nonapp') return fail('Your phone can’t see that one, so add it as a habit instead.')
  if (why === 'long') return fail(`That reads like more than an app name. ${TIP}`)
  return fail('Which app? Try “no Instagram before 11am” or “under 1h of YouTube”.')
}

/** text -> { rule, reason }: rule is null when the text isn't a goal we can track, and reason says why */
export function parseGoalDetailed(text, apps) {
  const raw = String(text ?? '').trim().replace(/\s+/g, ' ')
  if (!raw) return fail(`Type a goal in your own words. ${TIP}`)
  const base = { kind: null, apps: [], cats: undefined, pkgs: [], missing: [], minutes: null, before: null, after: null, days: null, text: raw }
  const finish = r => {
    const rule = { ...base, ...r }
    const named = rule.apps.filter(a => !CAT_LABELS.has(a))
    if (named.length) Object.assign(rule, resolveApps(named, apps))
    return { rule, reason: null }
  }
  let { days, s } = takeDays(' ' + raw.replace(/’/g, "'") + ' ')
  base.days = days
  const hadFreq = new RegExp(FREQ.source, 'i').test(s); s = s.replace(FREQ, ' ')
  const timeAfter = kw => s.match(new RegExp(`\\b(?:${kw})\\s+${T}(?![\\d:])`, 'i'))

  // sleep: "sleep 8h", "7.5 hours of sleep"; bedtimes count as phone down
  if (/\b(sleep|slept|asleep|bed|bedtime)\b/i.test(s)) {
    const bt = timeAfter('by|before|at')
    if (bt) return finish({ kind: 'phoneDown', before: parseTime(bt[1], 'pm') })
    const d = takeDuration(s)
    if (d.minutes) return finish({ kind: 'sleep', minutes: d.minutes })
  }
  // wake: "wake up by 7am", "up by 6:30", "get up before 7"
  const wk = s.match(new RegExp(`\\b(?:wake(?:\\s*up)?|get up|up|out of bed|rise)\\s+(?:by|before|at)\\s+${T}(?![\\d:])`, 'i'))
  if (wk) return finish({ kind: 'wake', before: parseTime(wk[1], 'am') })
  // phone down: "phone down by 10:30pm", "screens off by 11"
  if (/\b(phones?|screens?|devices?)\b/i.test(s) && /\b(down|off|away)\b/i.test(s)) {
    const t = timeAfter('by|at|before')
    if (t) return finish({ kind: 'phoneDown', before: parseTime(t[1], 'pm') })
  }
  // time windows: "no Instagram before 11am", "no TikTok after 9pm", "stay off X until noon"
  const w = timeAfter('before|until|till|til|after|past')
  if (w) {
    const after = /^(after|past)/i.test(w[0])
    if (!NEG.test(s)) return fail(`What should happen ${after ? 'after' : 'before'} then? Try “no Instagram ${after ? 'after 9pm' : 'before 11am'}” or “phone down by 10:30pm”.`)
    const sub = subject(s.replace(w[0], ' ').replace(NEG, ' '))
    if (!sub.apps) return whyNot(sub.why)
    if (!sub.apps.length) return after ? finish({ kind: 'phoneDown', before: parseTime(w[1], 'pm') }) : finish({ kind: 'appWindow', before: parseTime(w[1], 'day') })
    return finish({ kind: 'appWindow', apps: sub.apps, cats: sub.cats, [after ? 'after' : 'before']: parseTime(w[1], after ? 'pm' : 'day') })
  }
  // daily limits: "under 1h of YouTube", "max 30 min TikTok", "limit Reddit to 45m"
  const d = takeDuration(s)
  if (d.minutes != null) {
    const hasLimit = HAS_LIMIT.test(s)
    const sub = subject(d.s.replace(LIMIT_WORDS, ' '))
    if (sub.apps && (hasLimit || known(sub.apps))) return finish({ kind: 'appLimit', apps: sub.apps, cats: sub.cats, minutes: d.minutes })
    if (hasLimit) return whyNot(sub.why)
  }
  // "no TikTok on weekends" -> zero minutes, only for apps we recognise
  if (NEG.test(s) && d.minutes == null) {
    const sub = subject(s.replace(NEG, ' '))
    if (sub.apps?.length && (known(sub.apps) || resolveApps(sub.apps, apps).missing.length === 0)) return finish({ kind: 'appLimit', apps: sub.apps, cats: sub.cats, minutes: 0 })
    if (sub.why === 'nonapp') return whyNot('nonapp')
  }
  // habit-style goals: "meditate every morning", "read 20 minutes daily"
  const timed = timeAfter('by|before|at|until|after')
  const pm = s.match(PART)
  const rest = clean(s.replace(PART, ' ').replace(/^\s*(?:i want to|i'd like to|i will|i'll|try to|to)\b/i, ' '))
  if (rest && !timed && (hadFreq || pm || days || HABIT_VERB.test(rest))) {
    const part = pm ? (pm[1] || pm[2].replace(/s$/, '')).toLowerCase() : null
    return finish({ kind: 'habit', name: rest[0].toUpperCase() + rest.slice(1), part })
  }
  if (timed) return fail('What should happen at that time? Try “phone down by 10:30pm” or “no Instagram before 11am”.')
  return fail(`I can track phone use, sleep and wake-up times. ${TIP}`)
}
export const parseGoal = (text, apps) => parseGoalDetailed(text, apps).rule

// ---- plain words back ----
export const fmtMin = m => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)}h${r % 60 ? ` ${pad(r % 60)}m` : ''}` : `${r}m` }
export function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? 'pm' : 'am'}`
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
export function daysLabel(days) {
  if (!days) return ''
  if (same(days, WEEKDAYS)) return 'weekdays'
  if (same(days, [0, 6])) return 'weekends'
  if (same(days, [0, 1, 2, 3, 4])) return 'weeknights'
  return days.map(d => SHORT[d]).join(', ')
}
const names = r => r.apps.map(a => (CAT_LABELS.has(a) ? a.toLowerCase() : a)).join(' and ')
export function describeRule(r) {
  if (!r) return ''
  const dl = daysLabel(r.days), on = dl ? `, on ${dl}` : ''
  switch (r.kind) {
    case 'appLimit': return r.minutes === 0 ? `No ${names(r) || 'phone'}${on}` : `At most ${fmtMin(r.minutes)} of ${names(r) || 'screen time'} a day${on}`
    case 'appWindow': return `No ${names(r) || 'phone'} ${r.before ? `before ${fmtTime(r.before)}` : `after ${fmtTime(r.after)}`}${on}`
    case 'phoneDown': return `Phone down by ${fmtTime(r.before)}${on}`
    case 'wake': return `Up by ${fmtTime(r.before)}${on}`
    case 'sleep': return `Sleep at least ${fmtMin(r.minutes)}${on}`
    case 'habit': return `${r.name}${r.part ? ` every ${r.part}` : dl ? ` on ${dl}` : /\b(week|weekly|month)\b/i.test(r.name) ? '' : ' daily'} (as a habit)`
    default: return r.text || ''
  }
}
