// Evaluate habits that tick themselves from app use, sleep and first pickup. Pure, never throws.
import { sleepFrom } from './sleepLog.js'

const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null }

const keyOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** true when habit `h` (auto: 'app' | 'limit' | 'off' | 'sleep' | 'wake' | 'steps') is satisfied on `date`; anything else/missing data -> false.
 *  ctx: { phoneDays, sleep, steps ({ [dayKey]: steps | null }, steps.js dailySteps), now? }.
 *  'limit' and 'off' judge a whole day, so today only counts from 9 pm ('limit') or not until tomorrow ('off'). `ctx.now` defaults to the clock. */
export function autoDone(h, ctx, date) {
  try {
    const { phoneDays, sleep } = ctx || {}, now = ctx?.now ?? Date.now(), today = keyOf(now)
    switch (h?.auto) {
      case 'app': {
        const ms = phoneDays?.[date]?.apps?.[h.autoApp]?.ms
        return !!h.autoApp && ms > 0 && ms >= (h.autoMin > 0 ? h.autoMin : 1) * 60000
      }
      case 'limit': {
        const d = phoneDays?.[date]
        if (!h.autoApp || !d?.available || date > today || (date === today && new Date(now).getHours() < 21)) return false
        return (d.apps?.[h.autoApp]?.ms || 0) <= (h.autoMin > 0 ? h.autoMin : 30) * 60000
      }
      case 'off': {
        const d = phoneDays?.[date], lim = toMin(h.autoTime)
        if (lim == null || !d?.available || !Array.isArray(d.hourly) || date >= today) return false
        return d.hourly.slice(Math.floor(lim / 60)).reduce((a, b) => a + (b || 0), 0) < 5 * 60000
      }
      case 'sleep': {
        const ms = sleepFrom(sleep, date)
        return ms != null && h.autoHours > 0 && ms >= h.autoHours * 3600000
      }
      case 'wake': {
        const on = phoneDays?.[date]?.firstOn, lim = toMin(h.autoTime)
        if (!(on > 0) || lim == null) return false
        const d = new Date(on)
        return d.getHours() * 60 + d.getMinutes() < lim
      }
      case 'steps': {
        const n = ctx?.steps?.[date]
        return n != null && n >= (h.autoSteps > 0 ? h.autoSteps : 6000)
      }
      default: return false
    }
  } catch { return false }
}
