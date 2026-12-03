import { useEffect, useState } from 'react'

export function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : JSON.parse(raw)
    } catch { return initial }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full/blocked */ } }, [key, value])
  return [value, setValue]
}

const pad = n => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
/** keys for the last n days, oldest first, ending today */
export const lastDays = n => Array.from({ length: n }, (_, i) => dayKey(addDays(new Date(), i - (n - 1))))

/** consecutive-day streak ending today (or yesterday if today isn't done yet) */
export function streakOf(has) {
  let d = new Date()
  if (!has(dayKey(d))) d = addDays(d, -1)
  let n = 0
  while (has(dayKey(d))) { n++; d = addDays(d, -1) }
  return n
}
export function bestStreak(keys) {
  const sorted = [...new Set(keys)].sort()
  let best = 0, run = 0, prev = null
  for (const k of sorted) {
    run = prev && dayKey(addDays(parseKey(prev), 1)) === k ? run + 1 : 1
    best = Math.max(best, run); prev = k
  }
  return best
}
export const greeting = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
export const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
