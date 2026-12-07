// Journal look-back: recurring words in recent entries and the mood that goes with them. Pure, no model.
export const MIN_ENTRIES = 6

const STOP = new Set(`a about after again all also always am an and any are around as at back be because been before being but by came can could did do does done down each even ever every feel feeling feels felt few first for from get gets getting go goes going got great had has have having he her here him his how i if in into is it its ive just keep kind know last like little lot made make many me more most much my need never new next no not now of off oh ok okay on one only or other our out over own really right said same see she should since so some something still such take than that the their them then there these they thing things think this those though through time to today tonight too took try trying up us very want was way we well went were what when where which while who why will with without would yes yesterday yet you your day days week evening morning afternoon night lunch dinner breakfast good bad nice better best little lots quite thought felt feeling im dont didnt cant wasnt`.split(/\s+/))

// life areas: any of these words counts as the area's name
const AREAS = {
  work: 'work job boss office meeting colleague coworker career client deadline project shift',
  family: 'family mum mom dad mother father parent sister brother kid child son daughter grandma grandpa',
  sleep: 'sleep slept nap insomnia bed dream',
  exercise: 'exercise run running ran workout gym walk walking yoga swim swimming hike cycling',
  friends: 'friend friends party',
  money: 'money bill rent pay salary budget debt savings',
  health: 'health doctor sick ill pain headache medicine',
  study: 'study exam class homework lecture school course essay',
  partner: 'partner wife husband girlfriend boyfriend date',
  stress: 'stress stressed anxious anxiety worry worried overwhelmed panic',
}
const SYN = {}
for (const [area, words] of Object.entries(AREAS)) for (const w of words.split(' ')) SYN[w] = area

const stem = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y'
  : w.length > 4 && w.endsWith('sses') ? w.slice(0, -2)
  : w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w

/** distinct theme words in a text (ASCII words only; anything else is ignored) */
export function words(text) {
  const out = new Set()
  for (const raw of String(text || '').toLowerCase().replace(/['’]/g, '').match(/\p{L}+/gu) || []) {
    if (!/^[a-z]+$/.test(raw) || raw.length < 3 || STOP.has(raw)) continue
    const s = SYN[raw] || SYN[stem(raw)] || stem(raw)
    if (!STOP.has(s) && s.length >= 3) out.add(s)
  }
  return out
}

/** average mood (1-5) of entries that have one, or null */
export function themeMood(entries) {
  const m = entries.map(j => j.mood).filter(Boolean)
  return m.length ? m.reduce((a, b) => a + b, 0) / m.length : null
}

export const moodTone = m => m == null ? 'none' : m < 2.5 ? 'low' : m > 3.5 ? 'good' : 'mid'

const keyAgo = (today, days) => { const [y, m, d] = today.split('-').map(Number); const t = new Date(y, m - 1, d - days); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` }

/** entries in the last `days` days up to and including today */
export const recent = (journal, today, days = 30) => { const from = keyAgo(today, days - 1); return journal.filter(j => j.date >= from && j.date <= today) }

/** [{ word, count, mood }] for the last `days` days, most common first; count = entries mentioning it */
export function themes(journal, today, { days = 30, max = 5 } = {}) {
  const by = new Map()
  for (const j of recent(journal, today, days)) for (const w of words(j.text)) (by.get(w) || by.set(w, []).get(w)).push(j)
  return [...by].map(([word, es]) => ({ word, count: es.length, mood: themeMood(es) }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)).slice(0, max)
}

/** theme chips for the journal filter row: recurring words of the last 30 days, top `max`; none until MIN_ENTRIES recent entries */
export function themeChips(journal, today, max = 5) {
  if (recent(journal, today).length < MIN_ENTRIES) return []
  return themes(journal, today, { max: 12 }).filter(t => t.count > 1).slice(0, max)
}

/** does this entry mention the theme (including its synonyms)? */
export const entryHasTheme = (entry, word) => words(entry.text).has(SYN[word] || stem(word))

/** prompt for the on-device "Summarise my month" */
export function monthPrompt(entries) {
  const body = [...entries].sort((a, b) => a.ts - b.ts).slice(-25).map(j => `${j.date}${j.mood ? ` (mood ${j.mood}/5)` : ''}: ${String(j.text).slice(0, 300)}`).join('\n')
  return {
    system: 'You are Calm, a warm wellbeing coach. You are reading the user\'s private journal, with their permission. Reply in English unless the entries are in another language.',
    prompt: `Journal entries from the last month:\n"""${body.slice(0, 5000)}"""\n\nWrite exactly 3 short lines starting with "- ": what came up most, what seemed to help, and one gentle question to reflect on. Under 80 words.`,
    temperature: 0.6,
  }
}
