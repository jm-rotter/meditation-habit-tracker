// Pure journal helpers (no React), shared by Journal.jsx and tests/journalStats.test.mjs.
import { addDays, dayKey, parseKey } from './store.js'

/** lowercase, accents stripped: 'Café' -> 'cafe' (same approach as taskSearch.js) */
const norm = s => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const keyOf = d => typeof d === 'string' ? d : dayKey(d)

/** consecutive days with an entry, ending today (or yesterday if nothing is written today yet) */
export function journalStreak(journal, today = new Date()) {
  const days = new Set(journal.map(j => j.date))
  let d = parseKey(keyOf(today))
  if (!days.has(dayKey(d))) d = addDays(d, -1)
  let n = 0
  while (days.has(dayKey(d))) { n++; d = addDays(d, -1) }
  return n
}

/** entries written in today's calendar month */
export function entriesThisMonth(journal, today = new Date()) {
  const m = keyOf(today).slice(0, 7)
  return journal.filter(j => j.date?.startsWith(m)).length
}

/** same day `months` months earlier, clamped to the month's last day (Mar 31 -> Feb 28/29) */
const monthsBack = (d, months) => {
  const y = d.getFullYear(), m = d.getMonth() - months
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(d.getDate(), last))
}

/** 'On this day' look-back: [{ label, entry }] for a month and a year ago (latest entry of each day).
 *  Skips entries among the `shown` newest, so it never repeats one already on the first screen of the list. */
export function onThisDay(journal, today = new Date(), shown = 0) {
  const t = parseKey(keyOf(today))
  const first = new Set([...journal].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, shown))
  const offsets = [['A month ago', monthsBack(t, 1)], ['A year ago', monthsBack(t, 12)]]
  return offsets.flatMap(([label, d]) => {
    const k = dayKey(d)
    const hits = journal.filter(j => j.date === k)
    if (!hits.length) return []
    const entry = hits.reduce((a, b) => ((b.ts || 0) > (a.ts || 0) ? b : a))
    return first.has(entry) ? [] : [{ label, entry }]
  })
}

/** filter by mood value, month ('YYYY-MM') and text query (every word, case- and accent-insensitive); keeps order */
export function filterEntries(list, { mood = null, month = null, q = '' } = {}) {
  const words = norm(q).split(/\s+/).filter(Boolean)
  return list.filter(j => {
    if (mood && j.mood !== mood) return false
    if (month && !j.date?.startsWith(month)) return false
    if (!words.length) return true
    const h = norm(`${j.text || ''}\n${j.prompt || ''}`)
    return words.every(w => h.includes(w))
  })
}

/** months that have entries ('YYYY-MM'), newest first */
export const entryMonths = journal => [...new Set(journal.map(j => j.date?.slice(0, 7)).filter(Boolean))].sort().reverse()

/** preview line of an entry: its first non-blank line, whitespace collapsed (CSS ellipsises it) */
export const firstLine = text => (String(text || '').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).find(Boolean) || '')

/** the first `limit` items, and how many a 'Show N more' button adds (at most `step`) */
export const page = (list, limit, step = 20) => ({ items: list.slice(0, limit), more: Math.min(step, Math.max(0, list.length - limit)) })

export const GOOD_THINGS = 'Three good things'
/** three gratitude lines -> '1. …\n2. …\n3. …' (blank lines dropped, renumbered; '' when all blank) */
export const joinGoodThings = lines => lines.map(l => l.trim()).filter(Boolean).map((l, i) => `${i + 1}. ${l}`).join('\n')

/** stats line above the journal: streak + month count, or a gentle "last entry" nudge after a break; null if never journaled */
export function journalStatsLine(journal, today = new Date()) {
  const key = keyOf(today)
  const streak = journalStreak(journal, key), month = entriesThisMonth(journal, key)
  if (streak > 0 || month > 0) return [streak > 0 && `${streak}-day streak`, month > 0 && `${month} this month`].filter(Boolean).join(' · ')
  const last = journal.map(j => j.date).filter(d => d && d <= key).sort().pop()
  if (!last) return null
  const n = Math.round((parseKey(key) - parseKey(last)) / 864e5)
  return `Last entry ${n} ${n === 1 ? 'day' : 'days'} ago · write one today`
}
