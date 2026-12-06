// Personal picks for the Mind tab: continue a program, replay recent sessions, favourites, time filter. Pure, no React.
import { BREATHING, MEDITATIONS, SILENT } from './content.js'

export const TIME_BUCKETS = ['any', '5', '10', '15+']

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

/** 'any' | '5' (shortest <= 5) | '10' (shortest <= 10) | '15+' (longest >= 15) */
export function fitsTime(item, bucket = 'any') {
  if (bucket === 'any') return true
  const d = item?.durations || []
  if (!d.length) return false
  if (bucket === '15+') return Math.max(...d) >= 15
  return Math.min(...d) <= Number(bucket)
}

export const toggleFav = (list = [], id) => ((list || []).includes(id) ? list.filter(x => x !== id) : [...(list || []), id])

/** Favourite items, most recently starred first; drops keys no longer in the catalog. */
export const favItems = (list = [], catalog = CATALOG) => (list || []).map(k => catalog.find(c => c.key === k)).filter(Boolean).reverse()

/** Sheet's starting duration: the last minutes used if offered, else the second option. */
export const defaultMinutes = (item, last) => (last != null && item.durations.includes(last) ? last : item.durations[Math.min(1, item.durations.length - 1)])
