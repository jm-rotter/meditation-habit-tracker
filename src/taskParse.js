// Natural-language quick capture: "Call mom tomorrow 5pm !! #family" ->
// { title: 'Call mom', due: '<tomorrow>', time: '17:00', urgent: true, important: true, repeat: null, tags: ['family'] }
//
// Rules (kept predictable on purpose):
// - dates: today, tonight (today, 20:00 if no time), tomorrow/tmr/tmrw, day after tomorrow, weekday names
//   ("fri", "on friday", "next friday": the next occurrence, never today), "this weekend" / "weekend" (Saturday),
//   "next week" (next Monday), "next month" (the 1st), "in 3 days|weeks|months", "12/24", "12/24/27",
//   "dec 24", "24 dec", "december 24th", "2026-12-24", "on the 1st" (next date with that day of the month). Past month/day dates roll to next year.
//   "sat", "sun" and "wed" alone are too ambiguous ("sun cream"), so they need on/by/next/this/every/due.
// - times: "5pm", "5:30pm", "5:30 pm", "17:00", "at 9", "@9", "noon", "midnight". A bare "at N" with no am/pm
//   means 7-11 am, 12 noon, 1-6 pm. A time with no date means today, or tomorrow if that time has passed.
// - repeat: every day|weekday|week|month|year, every monday (and "every mon, wed and fri"), daily, weekdays, weekly,
//   monthly, yearly/annually. Intervals: "every 3 days", "every other week", "every 2 weeks on mon and thu",
//   "every 2 fridays", "every other monday", "biweekly"/"fortnightly", "every 2 months", "every 2 years"
//   ("other"/"second" = 2, also "third", "two".."six", "3rd"). A repeat with no date starts at its first occurrence from today.
// - priority: a standalone "!" = important, "!!" (or more) = urgent + important.
// - tags: "#tag" (letters, digits, - and _), lower-cased.
// Parsed parts are removed from the title. `opts.skip` (['date','time','repeat','priority','tags']) leaves
// those parts in the title, unparsed (the quick-add preview uses it when you tap a chip away).

import { firstOccurrence, keyOf, plusDays } from './taskDates.js'

const WEEKDAYS = [
  ['sunday', 'sun'], ['monday', 'mon', 'mond'], ['tuesday', 'tue', 'tues'], ['wednesday', 'wed', 'weds'],
  ['thursday', 'thu', 'thur', 'thurs'], ['friday', 'fri'], ['saturday', 'sat'],
]
const AMBIGUOUS = new Set(['sun', 'sat', 'wed'])
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const WD_ALL = WEEKDAYS.flat().sort((a, b) => b.length - a.length).join('|')
const wdIndex = w => WEEKDAYS.findIndex(names => names.includes(w.toLowerCase()))
const monthIndex = m => MONTHS.indexOf(m.toLowerCase().slice(0, 3))
const B = '(?<![\\p{L}\\p{N}#])' // start-of-word (unicode aware)
const E = '(?![\\p{L}\\p{N}])'   // end-of-word

const pad = n => String(n).padStart(2, '0')
const hm = (h, m = 0) => `${pad(h)}:${pad(m)}`

function validDate(y, m, d) {
  const x = new Date(y, m, d)
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d
}
/** month/day with no year: this year, or next year if it already passed */
function upcomingDate(m, d, now) {
  const today = keyOf(now)
  for (let y = now.getFullYear(), i = 0; i < 8; y++, i++) { // 8 years covers Feb 29
    if (validDate(y, m, d) && keyOf(new Date(y, m, d)) >= today) return keyOf(new Date(y, m, d))
  }
  return null
}
const nextWeekday = (wd, today) => { let k = plusDays(today, 1); while (new Date(k + 'T12:00').getDay() !== wd) k = plusDays(k, 1); return k }

export function parseTask(text, now = new Date(), opts = {}) {
  const skip = new Set(opts.skip || [])
  const today = keyOf(now)
  let s = ' ' + String(text || '').replace(/\s+/g, ' ') + ' '
  const out = { title: '', due: null, time: null, urgent: false, important: false, repeat: null, tags: [] }
  let tonight = false

  // run a regex once (or globally), blanking what matched; fn returns false to reject a match
  const take = (re, fn) => {
    let hit = false
    s = s.replace(re, (...a) => {
      if (fn(...a) === false) return a[0]
      hit = true
      return ' '
    })
    return hit
  }

  // tags
  if (!skip.has('tags')) take(new RegExp(`${B}#([\\p{L}\\p{N}_-]+)`, 'gu'), (m, tag) => { const t = tag.toLowerCase(); if (!out.tags.includes(t)) out.tags.push(t) })

  // priority
  if (!skip.has('priority')) {
    take(/(?<=\s)!{2,}(?=\s)/g, () => { out.urgent = true; out.important = true })
    take(/(?<=\s)!(?=\s)/g, () => { out.important = true })
  }

  // repeat
  if (!skip.has('repeat')) {
    const wdList = `(?:${WD_ALL})(?:(?:\\s*(?:,|and|&)\\s*|\\s+)(?:${WD_ALL}))*`
    const wdsList = `(?:${WD_ALL})s?(?:(?:\\s*(?:,|and|&)\\s*|\\s+)(?:${WD_ALL})s?)*` // also "fridays", "mondays and thursdays"
    const daysOf = list => [...new Set(list.toLowerCase().split(/\s*(?:,|and|&)\s*|\s+/).filter(Boolean).map(w => wdIndex(w) >= 0 ? wdIndex(w) : wdIndex(w.replace(/s$/, ''))).filter(i => i >= 0))].sort()
    const mk = (every, n, days) => ({ every, ...(n > 1 ? { n } : {}), ...(days ? { days } : {}) }) // n = 1 is stored without n, like older repeats
    const NUM = `other|second|third|fourth|two|three|four|five|six|\\d{1,2}(?:st|nd|rd|th)?`
    const numOf = w => ({ other: 2, second: 2, third: 3, fourth: 4, two: 2, three: 3, four: 4, five: 5, six: 6 })[w.toLowerCase()] ?? parseInt(w, 10)
    // "every 3 days", "every other week", "every 2 weeks on mon and thu", "every 2 months", "every 2 years"
    take(new RegExp(`${B}every\\s+(${NUM})\\s+(?:(day|month|year)s?|weeks?(?:\\s+(?:on\\s+)?(${wdList}))?)${E}`, 'iu'), (m, num, unit, list) => {
      const n = numOf(num)
      if (!(n >= 1)) return false
      out.repeat = mk(unit ? unit.toLowerCase() : 'week', n, list ? daysOf(list) : null)
    })
    // "every 2 fridays", "every other monday"
    if (!out.repeat) take(new RegExp(`${B}every\\s+(${NUM})\\s+(${wdsList})${E}`, 'iu'), (m, num, list) => {
      const n = numOf(num), days = daysOf(list)
      if (!(n >= 1) || !days.length) return false
      out.repeat = mk('week', n, days)
    })
    if (!out.repeat) take(new RegExp(`${B}(?:bi-?weekly|fortnightly|every\\s+fortnight)${E}`, 'iu'), () => { out.repeat = { every: 'week', n: 2 } })
    if (!out.repeat) take(new RegExp(`${B}(?:every\\s+(?:single\\s+)?year|yearly|annually)${E}`, 'iu'), () => { out.repeat = { every: 'year' } })
    if (!out.repeat) take(new RegExp(`${B}every\\s+(${wdList})${E}`, 'iu'), (m, list) => {
      out.repeat = { every: 'week', days: daysOf(list) }
    })
    if (!out.repeat) take(new RegExp(`${B}(?:every\\s+(?:single\\s+)?(day|weekday|week|month)|(daily)|(weekdays)|(weekly)|(monthly))${E}`, 'iu'), (m, unit, daily, wkdays, weekly, monthly) => {
      out.repeat = { every: daily ? 'day' : wkdays ? 'weekday' : weekly ? 'week' : monthly ? 'month' : unit.toLowerCase() }
    })
  }

  // time (before dates so "5:30" and "17:00" aren't read as dates)
  if (!skip.has('time')) {
    const setT = (h, m, ap) => {
      h = +h; m = +(m || 0)
      if (m > 59) return false
      if (ap) { if (h < 1 || h > 12) return false; ap = ap[0].toLowerCase(); if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0 }
      else if (h > 23) return false
      out.time = hm(h, m)
    }
    take(new RegExp(`${B}(?:at\\s+|@\\s*)?(\\d{1,2})(?::(\\d{2}))?\\s*([ap])\\.?m\\.?${E}`, 'iu'), (m, h, mm, ap) => setT(h, mm, ap + 'm'))
    if (!out.time) take(new RegExp(`${B}(?:at\\s+|@\\s*)?([01]?\\d|2[0-3]):([0-5]\\d)${E}`, 'u'), (m, h, mm) => setT(h, mm))
    if (!out.time) take(new RegExp(`${B}(?:at\\s+|@\\s*)(noon|midday|midnight)${E}|${B}(noon|midnight)${E}`, 'iu'), (m, a, b) => { out.time = /mid(?!day)/i.test(a || b) ? '00:00' : '12:00' })
    if (!out.time) take(new RegExp(`(?:${B}at\\s+|(?<=\\s)@\\s*)(\\d{1,2})${E}(?!\\s*(?:/|-\\d|${MONTH_RE}))`, 'iu'), (m, h) => {
      h = +h
      if (h < 1 || h > 12) return false
      out.time = hm(h <= 6 ? h + 12 : h)
    })
  }

  // dates
  if (!skip.has('date')) {
    const pre = '(?:(?:on|by|due|for|at)\\s+)?'
    const setD = k => { if (!k) return false; out.due = k }
    take(new RegExp(`${B}${pre}(?:the\\s+)?day\\s+after\\s+(?:tomorrow|tmrw?)${E}`, 'iu'), () => setD(plusDays(today, 2)))
    if (!out.due) take(new RegExp(`${B}${pre}(today|tonight|tomorrow|tomorow|tmrw?|tmw)${E}`, 'iu'), (m, w) => {
      w = w.toLowerCase()
      if (w === 'tonight') tonight = true
      setD(w === 'today' || w === 'tonight' ? today : plusDays(today, 1))
    })
    if (!out.due) take(new RegExp(`${B}in\\s+(a|an|one|two|three|four|five|six|seven|\\d{1,3})\\s+(day|week|month)s?${E}`, 'iu'), (m, n, unit) => {
      n = ({ a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 })[n.toLowerCase()] ?? +n
      unit = unit.toLowerCase()
      if (unit === 'month') { const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(now.getDate(), last)); return setD(keyOf(d)) }
      setD(plusDays(today, unit === 'week' ? n * 7 : n))
    })
    if (!out.due) take(new RegExp(`${B}${pre}next\\s+(week|month)${E}`, 'iu'), (m, u) => {
      if (u.toLowerCase() === 'month') return setD(keyOf(new Date(now.getFullYear(), now.getMonth() + 1, 1)))
      setD(nextWeekday(1, today))
    })
    if (!out.due) take(new RegExp(`${B}(?:(?:on|by|due|for|this)\\s+)?(?:the\\s+)?weekend${E}`, 'iu'), () => setD(now.getDay() === 6 ? today : nextWeekday(6, today)))
    if (!out.due) take(new RegExp(`${B}(?:(on|by|due|for|this|next)\\s+)?(${WD_ALL})${E}`, 'iu'), (m, p, w) => {
      if (!p && AMBIGUOUS.has(w.toLowerCase())) return false
      setD(nextWeekday(wdIndex(w), today))
    })
    if (!out.due) take(new RegExp(`${B}${pre}(\\d{4})-(\\d{2})-(\\d{2})${E}`, 'u'), (m, y, mo, d) => validDate(+y, mo - 1, +d) ? setD(`${y}-${mo}-${d}`) : false)
    if (!out.due) take(new RegExp(`${B}${pre}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?${E}`, 'u'), (m, mo, d, y) => {
      mo = +mo - 1; d = +d
      if (y) { y = +y < 100 ? 2000 + +y : +y; return validDate(y, mo, d) ? setD(keyOf(new Date(y, mo, d))) : false }
      return setD(upcomingDate(mo, d, now))
    })
    if (!out.due) take(new RegExp(`${B}${pre}(?:the\\s+)?${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${E}`, 'iu'), (m, mo, d, y) => {
      mo = monthIndex(mo); d = +d
      if (y) return validDate(+y, mo, d) ? setD(keyOf(new Date(+y, mo, d))) : false
      return setD(upcomingDate(mo, d, now))
    })
    if (!out.due) take(new RegExp(`${B}${pre}(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?(?:,?\\s+(\\d{4}))?${E}`, 'iu'), (m, d, mo, y) => {
      mo = monthIndex(mo); d = +d
      if (y) return validDate(+y, mo, d) ? setD(keyOf(new Date(+y, mo, d))) : false
      return setD(upcomingDate(mo, d, now))
    })
    // "on the 1st": the next date with that day of the month
    if (!out.due) take(new RegExp(`${B}${pre}the\\s+(\\d{1,2})(?:st|nd|rd|th)${E}`, 'iu'), (m, d) => {
      d = +d
      if (d < 1 || d > 31) return false
      for (let i = 0; i < 12; i++) { const y = now.getFullYear(), mo = now.getMonth() + i; const x = new Date(y, mo, d); if (x.getDate() === d && keyOf(x) >= today) return setD(keyOf(x)) }
      return false
    })
  }

  if (tonight && !out.time) out.time = '20:00'
  else if (tonight && out.time < '12:00') out.time = hm(+out.time.slice(0, 2) + 12, +out.time.slice(3)) // "tonight at 9" is 21:00
  // a time with no date: today, or tomorrow if it has already passed
  const from = out.time && out.time <= hm(now.getHours(), now.getMinutes()) ? plusDays(today, 1) : today
  // a repeat with no date starts at its first occurrence ("every friday 10am" is due on a Friday)
  if (out.repeat && !out.due) out.due = firstOccurrence(out.repeat, from)
  if (out.time && !out.due) out.due = from
  // a weekly repeat with no days repeats on the weekday it starts
  if (out.repeat?.every === 'week' && !out.repeat.days) out.repeat.days = [new Date(out.due + 'T12:00').getDay()]

  out.title = s.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim().replace(/^[,.;:\-–\s]+|[,;:\-–\s]+$/g, '').trim()
  return out
}

const URL_RE = /https?:\/\/\S+/g

/** turn the typed text into a task: parsed fields, URLs moved to notes, plus view defaults (e.g. planned for today) */
export function buildTask(text, { skip = [], defaults = {} } = {}, now = new Date()) {
  const urls = text.match(URL_RE) || []
  const p = parseTask(text.replace(URL_RE, ' '), now, { skip })
  if (skip.includes('priority')) p.title = p.title.replace(/(^|\s)!+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() // drop the marker, not the words
  const title = p.title || (urls[0] ? urls[0].replace(/^https?:\/\/(www\.)?/, '').slice(0, 80) : '')
  const prio = p.urgent || p.important || skip.includes('priority') // removing the priority chip clears defaults too
  return {
    title, notes: urls.join('\n'), due: p.due || (!skip.includes('date') && defaults.due) || null, time: p.time, repeat: p.repeat,
    tags: defaults.tags?.length && !skip.includes('tags') ? [...new Set([...defaults.tags, ...p.tags])] : p.tags, // default tags (from a tag search) unless removed
    urgent: prio ? p.urgent : !!defaults.urgent, important: prio ? p.important : !!defaults.important,
    today: !p.due && defaults.today && !skip.includes('plan') ? defaults.today : null,
  }
}
