// Today's calendar events, read-only, for "Now & next" (agenda.js). Events live only in React state:
// never written to localStorage or a store, never sent anywhere. Native bridge: native.js `calendar`.
import { useCallback, useEffect, useRef, useState } from 'react'
import { calendar } from './native.js'
import { dateOf, plusDays } from './taskDates.js'

const MIN = 60000, MAX = 100, NONE = []
const COLOR = /^#[0-9a-f]{6}$/i
const localDay = ms => { const d = new Date(ms); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime() }

/**
 * plugin events -> agenda items { kind: 'event', id, title, start, end, allDay, color? } clipped to `today`, sorted
 * (all-day first), deduped, at most 100. All-day events arrive as UTC midnights and become that local date; a timed
 * event covering the whole day counts as all-day; a zero-length event gets 15 minutes so it shows on the clock.
 */
export function toAgendaItems(events, today) {
  if (!Array.isArray(events) || !today) return []
  const ds = dateOf(today).getTime(), de = dateOf(plusDays(today, 1)).getTime()
  const seen = new Set(), out = []
  for (const e of events) {
    if (!e || !Number.isFinite(e.start) || !Number.isFinite(e.end)) continue
    const id = 'e-' + e.id
    if (seen.has(id)) continue
    let s = e.start, f = e.end
    if (e.allDay) { s = localDay(s); f = localDay(f); if (f <= s) { const d = new Date(s); d.setDate(d.getDate() + 1); f = d.getTime() } }
    else if (f <= s) f = s + 15 * MIN
    const a = Math.max(ds, s), b = Math.min(de, f)
    if (b <= a) continue
    seen.add(id)
    const allDay = !!e.allDay || (a === ds && b === de)
    out.push({ kind: 'event', id, title: String(e.title || '').trim() || 'Busy', start: a, end: b, allDay, ...(COLOR.test(e.color || '') ? { color: e.color } : {}) })
  }
  return out.sort((x, y) => !!y.allDay - !!x.allDay || x.start - y.start || x.end - y.end).slice(0, MAX)
}

// denied once: the "Show your calendar" link stays hidden until the app restarts (module state, not stored)
let declined = false

/**
 * useCalendarEvents(dayKey) -> { events, access, canAsk, request }. access: 'web' | 'unknown' | 'off' | 'on'.
 * Re-reads when the day changes and whenever the app comes back to the foreground (events may have changed).
 */
export function useCalendarEvents(day) {
  const [state, setState] = useState(() => ({ day, access: calendar.available ? 'unknown' : 'web', events: NONE }))
  const [hide, setHide] = useState(declined)
  const seq = useRef(0)
  const load = useCallback(async () => {
    if (!calendar.available || !day) return
    const n = ++seq.current
    const { granted } = await calendar.status()
    // ask a little either side: all-day events are keyed in UTC, toAgendaItems keeps only today's
    const events = granted ? await calendar.events(dateOf(plusDays(day, -1)).getTime(), dateOf(plusDays(day, 2)).getTime()) : []
    if (n === seq.current) setState({ day, access: granted ? 'on' : 'off', events: toAgendaItems(events, day) })
  }, [day])
  useEffect(() => {
    if (!calendar.available) return
    load()
    const vis = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', vis)
    window.addEventListener('focus', load)
    return () => { seq.current++; document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', load) }
  }, [load])
  const request = useCallback(async () => {
    if (await calendar.request()) return load()
    declined = true
    setHide(true)
  }, [load])
  const events = state.day === day ? state.events : NONE
  return { events, access: state.access, canAsk: state.access === 'off' && !hide, request }
}
