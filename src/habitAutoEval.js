// Evaluate habits that tick themselves from app use, sleep and first pickup. Pure, never throws.
import { sleepFrom } from './sleepLog.js'

const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null }

/** true when habit `h` (auto: 'app' | 'sleep' | 'wake') is satisfied on `date`; anything else/missing data -> false */
export function autoDone(h, ctx, date) {
  try {
    const { phoneDays, sleep } = ctx || {}
    switch (h?.auto) {
      case 'app': {
        const ms = phoneDays?.[date]?.apps?.[h.autoApp]?.ms
        return !!h.autoApp && ms > 0 && ms >= (h.autoMin > 0 ? h.autoMin : 1) * 60000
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
      default: return false
    }
  } catch { return false }
}
