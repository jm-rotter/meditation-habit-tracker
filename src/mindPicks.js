// Personal picks for the Mind tab: one For you pick, browse filters, favourites. Pure, no React.
import { BREATHING, MEDITATIONS, PROGRAMS, SILENT } from './content.js'
import { windDown } from './windDown.js'

export const itemKey = it => (it?.kind && it.id != null ? `${it.kind}:${it.id}` : null)

/** Every playable item with its kind and a stable key `${kind}:${id}`. */
export function buildCatalog(med = [], breath = [], silent = null) {
  const mk = (m, kind) => ({ ...m, kind, key: `${kind}:${m.id}` })
  return [...med.map(m => mk(m, 'guided')), ...breath.map(b => mk(b, 'breath')), ...(silent ? [mk(silent, 'silent')] : [])]
}

export const CATALOG = buildCatalog(MEDITATIONS, BREATHING, SILENT)

/** Most recent distinct sessions still in the catalog, newest first, with the minutes last used. Sessions store { title, kind, minutes, ts }. */
export function recentItems(sessions = [], catalog = CATALOG, max = 4) {
  const ordered = (sessions || []).map((s, i) => [s, i]).filter(([s]) => s?.title)
    .sort(([a, i], [b, j]) => (b.ts || 0) - (a.ts || 0) || j - i)
  const out = [], seen = new Set()
  for (const [s] of ordered) {
    if (out.length >= max) break
    const item = catalog.find(c => c.title === s.title && (!s.kind || c.kind === s.kind))
    if (!item || seen.has(item.key)) continue
    seen.add(item.key)
    out.push({ ...item, lastMinutes: s.minutes })
  }
  return out
}

/** The started, unfinished program practised most recently and not already done today: { program, next, last } or null. */
export function continueProgram(programs = {}, list = [], today) {
  let best = null
  for (const p of list) {
    const st = programs?.[p.id], done = st?.done || {}, dates = Object.values(done)
    if (!dates.length || dates.includes(today)) continue
    const next = p.days.findIndex((_, i) => !done[i])
    if (next === -1) continue
    const last = dates.reduce((m, d) => (d > m ? d : m), '')
    if (!best || last > best.last || (last === best.last && (st.started || 0) > best.started)) best = { program: p, next, last, started: st.started || 0 }
  }
  return best && { program: best.program, next: best.next, last: best.last }
}

export const toggleFav = (list = [], id) => ((list || []).includes(id) ? list.filter(x => x !== id) : [...(list || []), id])

/** Sheet's starting duration: the last minutes used if offered, else the second option. */
export const defaultMinutes = (item, last) => (last != null && item.durations.includes(last) ? last : item.durations[Math.min(1, item.durations.length - 1)])

// Time-of-day picks, first one you didn't just do wins. Night (20-4) uses the wind-down pick.
const BY_HOUR = [[4, ['guided:morning', 'breath:coherent']], [11, ['guided:focus-reset', 'breath:box']], [17, ['guided:stress', 'breath:calm']]]

/** The one For you item: continue the active program, else a pick for the hour. { kind: 'program', program, next, minutes } | { ...item, minutes } | null */
export function forYou({ programs = {}, sessions = [], hour = 12, catalog = CATALOG, list = PROGRAMS, today, mood } = {}) {
  const cont = continueProgram(programs, list, today)
  if (cont) return { kind: 'program', key: `program:${cont.program.id}`, program: cont.program, next: cont.next, minutes: cont.program.days[cont.next].minutes }
  if (hour >= 20 || hour < 4) return windDown({ now: new Date(2000, 0, 1, hour), mood, sessions, catalog })
  const keys = BY_HOUR.findLast(([from]) => hour >= from)[1]
  const last = recentItems(sessions, catalog, 1)[0]
  const pool = keys.map(k => catalog.find(c => c.key === k)).filter(Boolean)
  const it = pool.find(c => c.key !== last?.key) || pool[0]
  return it ? { ...it, minutes: defaultMinutes(it) } : null
}

export const BROWSE = ['All', 'Breathing', 'Morning', 'Focus', 'Sleep', 'Stress']
const FILTER = {
  Breathing: c => c.kind === 'breath',
  Morning: c => ['Morning', 'Gratitude'].includes(c.category) || c.key === 'breath:coherent',
  Focus: c => c.category === 'Focus' || c.key === 'breath:box' || c.kind === 'silent',
  Sleep: c => ['Sleep', 'Stories'].includes(c.category) || c.key === 'breath:478',
  Stress: c => ['Stress', 'Anxiety', 'Kindness'].includes(c.category) || c.key === 'breath:calm',
}

/** Browse rows for one filter, favourites first (marked fav). All leaves out the long sleep stories. */
export function browse(filter, catalog = CATALOG, favs = []) {
  const keep = FILTER[filter] || (c => c.category !== 'Stories')
  const rows = catalog.filter(keep).map(c => ({ ...c, fav: (favs || []).includes(c.key) }))
  return [...rows.filter(r => r.fav), ...rows.filter(r => !r.fav)]
}
