// Evening wind-down: one suggested sleep or breathing session after 8pm. Pure, no React.
import { CATALOG, recentItems } from './mindPicks.js'

export const windDownLabel = it => `Wind down · ${it.minutes} min`
const isNight = h => h >= 20 || h < 4
// Closest offered length to the target (ties go shorter), never below the floor if something longer exists.
const near = (ds, target, floor = 0) => {
  const ok = ds.filter(d => d >= floor), pool = ok.length ? ok : ds
  return pool.reduce((b, d) => (Math.abs(d - target) < Math.abs(b - target) ? d : b), pool[0])
}

/** One session for tonight { ...item, minutes } or null. Low mood (1-2) leans to a short breathing exercise. */
export function windDown({ now = new Date(), mood, sessions = [], catalog = CATALOG } = {}) {
  if (!isNight(now.getHours())) return null
  const sleep = catalog.filter(c => c.kind === 'guided' && c.category === 'Sleep')
  const breath = ['calm', '478'].map(id => catalog.find(c => c.kind === 'breath' && c.id === id)).filter(Boolean)
  const low = mood != null && mood <= 2
  const pool = (low ? [...breath, ...sleep] : [...sleep, ...breath]).filter(c => c.durations?.length)
  if (!pool.length) return null
  const last = recentItems(sessions, catalog, 1)[0]
  const it = pool.find(c => c.key !== last?.key) || pool[0]
  const minutes = it.kind === 'breath' ? near(it.durations, low ? 3 : 5, 3) : near(it.durations, 10)
  return { ...it, minutes }
}
