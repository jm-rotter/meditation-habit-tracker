import { isNative } from './native.js'
import { holdAt } from './digest.js'

// Task reminders (native only): one notification at a task's due date + time, with Done and
// "Snooze 1h" actions. Ids live in 90000–99999, derived from the task id.
const MIN_ID = 90000, SLOTS = 10000, HORIZON = 60 * 864e5
const hash = s => { let x = 11; for (const c of String(s)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0; return x }
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
export const isTaskReminderId = id => id >= MIN_ID && id < MIN_ID + SLOTS

let typesReady = null
const registerTypes = ln => (typesReady ??= ln.registerActionTypes({ types: [{ id: 'TASK', actions: [{ id: 'done', title: 'Done ✓' }, { id: 'snooze', title: 'Snooze 1h' }] }] }).catch(() => { typesReady = null }))

/** when a task's reminder should fire, or null */
export function reminderAt(t, quiet = null) {
  if (t.done || !t.due || !/^\d{2}:\d{2}$/.test(t.time || '') || t.remind === false) return null
  const at = holdAt(new Date(`${t.due}T${t.time}:00`), quiet).getTime() // held until quiet hours end, if on
  return at > Date.now() && at - Date.now() < HORIZON ? at : null
}

async function sync(tasks, quiet) {
  const ln = await LN()
  const pending = ((await ln.getPending())?.notifications || []).filter(n => isTaskReminderId(n.id))
  if (pending.length) await ln.cancel({ notifications: pending.map(n => ({ id: n.id })) })
  const want = tasks.map(t => ({ t, at: reminderAt(t, quiet) })).filter(x => x.at).sort((a, b) => a.at - b.at).slice(0, 60)
  if (!want.length || (await ln.checkPermissions())?.display !== 'granted') return
  await registerTypes(ln)
  const used = new Set()
  const notifications = want.map(({ t, at }) => {
    let slot = hash(t.id) % SLOTS
    while (used.has(slot)) slot = (slot + 1) % SLOTS
    used.add(slot)
    const sub = t.subtasks?.length ? ` · ${t.subtasks.filter(s => s.done).length}/${t.subtasks.length} steps` : ''
    return { id: MIN_ID + slot, title: t.title, body: `Due now${sub}`, actionTypeId: 'TASK', extra: { taskId: t.id }, schedule: { at: new Date(at), allowWhileIdle: true } }
  })
  await ln.schedule({ notifications })
}

let chain = Promise.resolve()
/** cancel this app's pending task reminders and reschedule them from the current tasks */
export function syncTaskReminders(tasks, quiet = null) {
  if (!isNative) return chain
  return (chain = chain.then(() => sync(tasks, quiet)).catch(() => {}))
}

/** notification action handling; returns an unsubscribe function */
export async function listenTaskReminders({ onDone, onSnooze, onTap }) {
  if (!isNative) return () => {}
  const sub = await (await LN()).addListener('localNotificationActionPerformed', e => {
    const id = e.notification?.extra?.taskId
    if (!id) return
    if (e.actionId === 'done') onDone(id)
    else if (e.actionId === 'snooze') onSnooze(id)
    else if (e.actionId === 'tap') onTap?.(id)
  })
  return () => sub.remove()
}

/** the task fields that move a reminder 1 hour from now */
export function snoozePatch() {
  const d = new Date(Date.now() + 3600e3)
  const pad = n => String(n).padStart(2, '0')
  return { due: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, remind: true }
}
