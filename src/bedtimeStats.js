// Bedtime regularity. Pure, no React. Entries: array or { [day]: { bed } } of sleep entries.
import { bedMinutes } from './sleepLog.js'

const pad = n => String(n).padStart(2, '0')
export const MIN_NIGHTS = 4

/** { typical:'23:10', spreadMin, label } from at least 4 bedtimes (after-midnight aware), else null. */
export function consistency(entries) {
  const list = Array.isArray(entries) ? entries : Object.values(entries || {})
  const beds = list.filter(e => e?.bed > 0).map(e => bedMinutes(e.bed))
  if (beds.length < MIN_NIGHTS) return null
  const mean = beds.reduce((s, x) => s + x, 0) / beds.length
  const spreadMin = Math.round(Math.sqrt(beds.reduce((s, x) => s + (x - mean) ** 2, 0) / beds.length))
  const m = Math.round(mean) % 1440
  return { typical: `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, spreadMin, label: spreadMin < 30 ? 'Steady' : spreadMin < 60 ? 'Varies' : 'Irregular' }
}
