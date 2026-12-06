import { isNative } from './native.js'
// Bedtime nudge: one gentle "wind down" notification, 30 min before a bedtime worked out from your
// own usual wake time and sleep goal. Pure helpers + the native scheduler (loaded lazily).
// Settings: bedNudge?: { on, bed: 'HH:MM' | null }  (null = use the suggestion); sleep goal is settings.sleepTarget
export const BED_ID = 4110
export const LEAD_MIN = 30
const NIGHTS = 14, MIN_NIGHTS = 3, FALLBACK_WAKE = 7 * 60

const hm = m => { const x = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
const mins = s => { const [h, m] = String(s).split(':').map(Number); return (h || 0) * 60 + (m || 0) }

/** { wake, bed, nights, fallback } from the median wake time of the last 14 confirmed nights (7:00 until 3 exist) */
export function suggestBedtime(sleep, goalH = 8) {
  const w = Object.keys(sleep || {}).sort().reverse().map(k => sleep[k]).filter(e => e?.confirmed && e.wake > 0).slice(0, NIGHTS)
    .map(e => { const d = new Date(e.wake); return d.getHours() * 60 + d.getMinutes() }).sort((a, b) => a - b)
  const fallback = w.length < MIN_NIGHTS
  const wake = fallback ? FALLBACK_WAKE : (w.length % 2 ? w[(w.length - 1) / 2] : (w[w.length / 2 - 1] + w[w.length / 2]) / 2)
  return { wake: hm(wake), bed: hm(wake - goalH * 60), nights: w.length, fallback }
}

/** { hour, minute } of the notification for a bedtime 'HH:MM' */
export function nudgeHM(bed) { const [hour, minute] = hm(mins(bed) - LEAD_MIN).split(':').map(Number); return { hour, minute } }

/** next time the nudge for bedtime 'HH:MM' fires after `now` */
export function nudgeAt(bed, now = new Date()) {
  const { hour, minute } = nudgeHM(bed)
  const d = new Date(now); d.setHours(hour, minute, 0, 0)
  if (d <= now) d.setDate(d.getDate() + 1)
  return d
}

/** '23:05' -> '11:05pm' */
export function fmtHM(s) {
  const m = mins(s), h = Math.floor(m / 60) % 24
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`
}
export const nudgeBody = bed => `Wind down: bed by ${fmtHM(bed)}`

/** the bedtime in effect: the user's own, else the suggestion */
export const bedOf = (cfg, sleep, goalH = 8) => cfg?.bed || suggestBedtime(sleep, goalH).bed

const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
let chain = Promise.resolve()
/** schedule the daily nudge (or cancel id 4110 when off); resolves false if notifications are blocked */
export function syncBedtimeNudge(settings, sleep) {
  return (chain = chain.then(async () => {
    if (!isNative) return true
    const ln = await LN(), cfg = settings?.bedNudge
    await ln.cancel({ notifications: [{ id: BED_ID }] })
    if (!cfg?.on) return true
    const perm = await ln.checkPermissions().catch(() => null)
    if ((perm?.display !== 'granted') && (await ln.requestPermissions().catch(() => null))?.display !== 'granted') return false
    const bed = bedOf(cfg, sleep, settings.sleepTarget || 8)
    await ln.schedule({ notifications: [{ id: BED_ID, title: 'Bedtime soon', body: nudgeBody(bed), extra: { link: 'calmhabits://sleep' }, schedule: { on: nudgeHM(bed), allowWhileIdle: true } }] })
    return true
  }).catch(() => false))
}

/** tapping the nudge opens its link; returns an unsubscribe function */
export async function listenBedtimeNudge(onLink) {
  if (!isNative) return () => {}
  const sub = await (await LN()).addListener('localNotificationActionPerformed', e => {
    if (e.notification?.id === BED_ID && e.notification.extra?.link) onLink(e.notification.extra.link)
  })
  return () => sub.remove()
}
