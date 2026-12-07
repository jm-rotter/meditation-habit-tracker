import { parseKey } from './store.js'

export const toMs = (key, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const d = parseKey(key); d.setHours(h, m, 0, 0); return d.getTime() }
export const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
export const clock = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
export const fmtSpan = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m` }
