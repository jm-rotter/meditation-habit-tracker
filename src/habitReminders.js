import { isNative } from './native.js'
import { isPaused, scheduleOf } from './habitStats.js'
import { holdTime } from './digest.js'

// Per-habit reminders (native only). Ids live in 50000–89999: a slot of 10 per habit, derived from
// its id (offset 0 = daily, 1–7 = Capacitor weekday 1=Sunday…7=Saturday).
const MIN_ID = 50000, MAX_ID = 89999, SLOTS = 4000
const hash = s => { let x = 7; for (const c of String(s)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0; return x }
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
export const isHabitReminderId = id => id >= MIN_ID && id <= MAX_ID

let typesReady = null
const registerTypes = ln => (typesReady ??= ln.registerActionTypes({ types: [{ id: 'HABIT', actions: [{ id: 'done', title: 'Done ✓' }] }] }).catch(() => { typesReady = null }))

/** ask for notification permission (call from a user gesture, e.g. saving a reminder) */
export async function ensureReminderPermission() {
  if (!isNative) return false
  const ln = await LN()
  if ((await ln.checkPermissions().catch(() => null))?.display === 'granted') return true
  return (await ln.requestPermissions().catch(() => null))?.display === 'granted'
}

async function sync(habits, quiet) {
  const ln = await LN()
  const pending = ((await ln.getPending())?.notifications || []).filter(n => isHabitReminderId(n.id))
  if (pending.length) await ln.cancel({ notifications: pending.map(n => ({ id: n.id })) })
  const t = new Date(), today = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  // a paused habit ("pause a week") stays quiet; reminders come back on the first sync after the pause ends
  const want = habits.filter(h => /^\d{2}:\d{2}$/.test(h.remind || '') && !isPaused(h, today)).sort((a, b) => (a.id < b.id ? -1 : 1))
  if (!want.length || (await ln.checkPermissions())?.display !== 'granted') return
  await registerTypes(ln)
  const used = new Set(), notifications = []
  for (const h of want) {
    let slot = hash(h.id) % SLOTS
    while (used.has(slot)) slot = (slot + 1) % SLOTS // resolve rare collisions deterministically
    used.add(slot)
    // quiet hours (if on) hold a reminder until they end; no quiet hours = exactly the saved time
    const held = holdTime(h.remind, quiet), [hour, minute] = held.hm.split(':').map(Number), s = scheduleOf(h)
    const base = { title: 'Habit reminder', body: `${h.icon} ${h.name} — tap Done when it's done`, actionTypeId: 'HABIT', extra: { habitId: h.id } }
    if (s.type === 'days') for (const d of s.days) notifications.push({ ...base, id: MIN_ID + slot * 10 + d + 1, schedule: { on: { weekday: ((d + held.dayShift) % 7) + 1, hour, minute }, allowWhileIdle: true } })
    else notifications.push({ ...base, id: MIN_ID + slot * 10, schedule: { on: { hour, minute }, allowWhileIdle: true } })
  }
  await ln.schedule({ notifications })
}

let chain = Promise.resolve()
/** cancel this app's pending habit reminders and reschedule them from the current habits (quiet = { from, to } or null) */
export function syncHabitReminders(habits, quiet = null) {
  if (!isNative) return chain
  return (chain = chain.then(() => sync(habits, quiet)).catch(() => {}))
}

/** notification Done / tap handling; returns an unsubscribe function */
export async function listenHabitReminders({ onDone, onTap }) {
  if (!isNative) return () => {}
  const sub = await (await LN()).addListener('localNotificationActionPerformed', e => {
    const id = e.notification?.extra?.habitId
    if (!id) return
    if (e.actionId === 'done') onDone(id)
    else if (e.actionId === 'tap') onTap?.(id)
  })
  return () => sub.remove()
}
