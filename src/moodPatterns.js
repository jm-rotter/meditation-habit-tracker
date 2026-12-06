import { MOOD_TAGS } from './content-more.js'
import { isScheduled, isSkipped, weekKeys } from './habitStats.js'
import { addDays, dayKey, parseKey } from './store.js'

// Mood patterns: which tags, habits and practices go with better (or worse) mood days.
// Pure (no React). Compares mean mood on days with vs without each factor. Correlation, not cause.

export const MIN_DAYS = 8 // mood check-ins needed before showing anything
const MIN_SIDE = 3 // days needed on each side of a comparison
const MIN_DIFF = 0.3 // smallest gap worth showing (mood is 1..5)
const MAX_LIFTS = 3, MAX_DRAGS = 2

export const TAG_ICONS = { Work: '💼', Study: '📚', Sleep: '😴', Exercise: '🏋️', Family: '👪', Friends: '🫂', Health: '🩺', Weather: '🌤️', Food: '🍲', Nature: '🌿', 'Screen time': '📱', 'Alone time': '🌙' }

const mean = a => a.reduce((s, v) => s + v, 0) / a.length
const validMood = v => typeof v === 'number' && v >= 1 && v <= 5

/** compare mood on days where has(k) is true/false; null = not enough data or too small a gap */
function compare(days, moods, has, meta) {
  const withM = [], without = []
  for (const k of days) { const v = has(k); if (v === true) withM.push(moods[k]); else if (v === false) without.push(moods[k]) }
  if (withM.length < MIN_SIDE || without.length < MIN_SIDE) return null
  const diff = mean(withM) - mean(without)
  if (Math.abs(diff) < MIN_DIFF) return null
  return { ...meta, diff, nWith: withM.length, nWithout: without.length }
}

/**
 * → { ready, need, days, lifts: [{ id, label, icon, diff, nWith, nWithout }], drags: [...] }
 * habitDone(h, k) is the store predicate (auto-tracked habits count). Habit days only count when
 * scheduled, on/after h.created and not a rest day; for those, has() returns undefined to drop the day.
 * Today only counts once the habit is done (an unticked habit today is not a miss yet).
 */
export function moodPatterns({ moods = {}, moodTags = {}, habits = [], habitDone = () => false, minutesByDay = {}, focusByDay = {}, journal = [], today = dayKey(), days = 60 } = {}) {
  const from = dayKey(addDays(parseKey(today), -(days - 1)))
  const keys = Object.keys(moods || {}).filter(k => k >= from && k <= today && validMood(moods[k])).sort()
  const need = Math.max(0, MIN_DAYS - keys.length)
  if (need) return { ready: false, need, days: keys.length, lifts: [], drags: [] }

  const found = []
  const add = f => { if (f) found.push(f) }
  for (const tag of MOOD_TAGS) add(compare(keys, moods, k => (moodTags?.[k] || []).includes(tag), { id: `tag:${tag}`, label: tag, icon: TAG_ICONS[tag] || '🏷️' }))
  for (const h of habits || []) {
    add(compare(keys, moods, k => {
      if (!isScheduled(h, k) || (h.created && k < h.created) || isSkipped(h, k)) return undefined
      const done = !!habitDone(h, k)
      return done || k !== today ? done : undefined // today isn't a miss until it's over
    },
      { id: `habit:${h.id}`, label: h.name, icon: h.icon || '✅' }))
  }
  add(compare(keys, moods, k => (minutesByDay?.[k] || 0) > 0, { id: 'meditate', label: 'Meditated', icon: '🧘' }))
  add(compare(keys, moods, k => (focusByDay?.[k] || 0) >= 25, { id: 'focus', label: 'Focused 25+ min', icon: '🎯' }))
  const wrote = new Set((journal || []).map(j => j.date))
  add(compare(keys, moods, k => wrote.has(k), { id: 'journal', label: 'Journaled', icon: '📓' }))

  return {
    ready: true, need: 0, days: keys.length,
    lifts: found.filter(f => f.diff > 0).sort((a, b) => b.diff - a.diff || b.nWith - a.nWith).slice(0, MAX_LIFTS),
    drags: found.filter(f => f.diff < 0).sort((a, b) => a.diff - b.diff || b.nWith - a.nWith).slice(0, MAX_DRAGS),
  }
}

/** 5 weeks of days (35 cells) ending with the week that contains today: { key, mood | null, future } */
export function moodCalendar(moods = {}, { today = dayKey(), weekStart = 1 } = {}) {
  const first = parseKey(weekKeys(today, weekStart)[0])
  return Array.from({ length: 35 }, (_, i) => {
    const key = dayKey(addDays(first, i - 28))
    const v = moods?.[key]
    return { key, mood: validMood(v) ? v : null, future: key > today }
  })
}

/** "+0.6" / "−0.4" (one decimal, real minus sign) */
export const fmtDiff = d => `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`
