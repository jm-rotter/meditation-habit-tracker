// Daily steps from the phone's step counter (StepsPlugin.java keeps cumulative readings since boot). Pure.
const pad = n => String(n).padStart(2, '0')
const keyOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const dayStart = (t, add = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime() }
const valid = s => s && s.ts > 0 && Number.isFinite(s.total) && s.total >= 0

/**
 * samples [{ ts, total }] -> { [dayKey]: steps | null } for every day with a reading.
 * The steps between two readings are spread over the days they span by time. When the counter drops the phone
 * rebooted and counts from zero again, so the new total is the steps since then. A day needs a reading on it and
 * one before it (that day or the day before), else it is null: one reading on its own says nothing.
 */
export function dailySteps(samples) {
  const s = (Array.isArray(samples) ? samples.filter(valid) : []).sort((a, b) => a.ts - b.ts)
  const sum = {}, ok = {}
  s.forEach((b, i) => {
    const k = keyOf(b.ts), a = s[i - 1]
    ok[k] ||= !!a && (keyOf(a.ts) === k || keyOf(a.ts) === keyOf(dayStart(b.ts, -1)))
    if (!a || b.ts === a.ts) return
    const steps = b.total >= a.total ? b.total - a.total : b.total, span = b.ts - a.ts
    for (let t = a.ts; t < b.ts;) {
      const end = Math.min(b.ts, dayStart(t, 1)), d = keyOf(t)
      sum[d] = (sum[d] || 0) + steps * (end - t) / span
      t = end
    }
  })
  return Object.fromEntries(Object.keys(ok).map(k => [k, ok[k] ? Math.round(sum[k] || 0) : null]))
}

/** new readings merged in by time (at most `max`, newest kept); returns `a` itself when nothing is new */
export function mergeSamples(a, b, max = 1000) {
  const have = new Set((a || []).map(s => s.ts))
  const add = (Array.isArray(b) ? b : []).filter(s => valid(s) && !have.has(s.ts))
  if (!add.length) return a || []
  return [...(a || []), ...add.map(({ ts, total }) => ({ ts, total }))].sort((x, y) => x.ts - y.ts).slice(-max)
}

export const fmtSteps = n => Math.round(n).toLocaleString('en-US')
