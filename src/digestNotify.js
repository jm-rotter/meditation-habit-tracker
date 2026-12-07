import { isNative } from './native.js'
import { DIGEST_ID, DAYS, digestPlan, replyTasks } from './digest.js'

// The morning brief (native only): the next 3 mornings as one-off local notifications, so each
// day's text matches that day. Re-synced whenever the data behind it changes and on every app open.
// Ids DIGEST_ID .. DIGEST_ID + DAYS - 1 (4102–4104). Its 'Plan my day' action takes a typed reply.
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
const IDS = Array.from({ length: DAYS }, (_, i) => ({ id: DIGEST_ID + i }))
const EV = 'localNotificationActionPerformed'

/** is notification permission granted? (native only) */
export async function notifyAllowed() {
  return isNative && (await (await LN()).checkPermissions().catch(() => null))?.display === 'granted'
}

export const NOTIFY_EVENT = 'ch-notify-permission'
/** ask for notification permission; resolves false when blocked. Tells the app so it schedules the brief now. */
export async function allowNotify() {
  const ok = (await notifyAllowed()) || (isNative && (await (await LN()).requestPermissions().catch(() => null))?.display === 'granted')
  if (ok) window.dispatchEvent(new Event(NOTIFY_EVENT))
  return ok
}

// Action types are stored per id on Android, so BRIEF sits beside HABIT and TASK without replacing them.
// Known plugin limit: @capacitor/local-notifications 7.0.7 on Android labels the reply field with the action title
// ('Plan my day') and ignores inputPlaceholder; iOS shows the placeholder. Changing that needs native work.
const BRIEF = { id: 'BRIEF', actions: [{ id: 'plan', title: 'Plan my day', input: true, inputPlaceholder: 'gym at 7, report, call mum', inputButtonTitle: 'Plan' }] }
let typesReady = null
const registerTypes = ln => (typesReady ??= ln.registerActionTypes({ types: [BRIEF] }).catch(() => { typesReady = null }))

async function sync(input) {
  const ln = await LN()
  await ln.cancel({ notifications: [...IDS, { id: 4101 }] }) // 4101: the old daily reminder (removed in 2.8.0), so an upgraded phone stops getting it
  const plan = digestPlan(input)
  if (!plan.length || (await ln.checkPermissions())?.display !== 'granted') return
  await registerTypes(ln)
  await ln.schedule({ notifications: plan.map(p => ({ id: p.id, title: p.title, body: p.body, actionTypeId: 'BRIEF', extra: { digest: true }, schedule: { at: p.at, allowWhileIdle: true } })) })
}

let chain = Promise.resolve()
/** cancel the pending digests and schedule the next 3 days from { settings, tasks, habits, goals, sleep, phoneDays, habitDone } */
export function syncDigest(input) {
  if (!isNative) return chain
  return (chain = chain.then(() => sync({ ...input, now: new Date() })).catch(() => {}))
}

// ---- notification actions ----
// Capacitor hands the action that launched the app to the first listener only, so all notification actions
// come through this one, added on import before any screen mounts. A brief reply is kept in localStorage
// until the app applies it (applyBriefReply); other actions go to onNotifyAction subscribers, and the ones
// that arrived before anyone subscribed are replayed to everyone who subscribes during startup.
const REPLY_KEY = 'ch.briefReply'
export const BRIEF_EVENT = 'ch-brief'
const subs = new Set(), early = []
let hub = null
const startHub = () => (hub ??= LN().then(ln => ln.addListener(EV, e => {
  if (e.notification?.extra?.digest) {
    const text = e.actionId === 'plan' ? String(e.inputValue || '').trim() : ''
    if (text) { const prev = localStorage.getItem(REPLY_KEY); localStorage.setItem(REPLY_KEY, prev ? `${prev}\n${text}` : text) }
    window.dispatchEvent(new Event(BRIEF_EVENT))
  } else if (subs.size) subs.forEach(f => f(e))
  else early.push(e)
})).catch(() => { hub = null }))
if (isNative) startHub()

/** listen to notification actions other than the brief's; resolves to an unsubscribe function */
export async function onNotifyAction(fn) {
  if (!isNative) return () => {}
  await startHub()
  if (!subs.size && early.length) setTimeout(() => { early.length = 0 })
  subs.add(fn)
  early.forEach(e => fn(e))
  return () => subs.delete(fn)
}

/** turn a queued brief reply into today's plan, once: new tasks and reused ones get a time in today's free time (so a
 *  reply after the day was already auto-planned is still placed). Toasts 'Added 3 things from your reply' with Undo. */
export function applyBriefReply({ tasks, focus, sessions, focusLen, addTask, updateTask, removeTask, restoreTasks, toast }) {
  const text = localStorage.getItem(REPLY_KEY)
  if (!text) return false
  localStorage.removeItem(REPLY_KEY)
  const { add, update } = replyTasks(text, { tasks, focus, sessions, focusLen })
  const n = add.length + update.length
  if (!n) return false
  const snaps = update.map(u => tasks.find(t => t.id === u.id)).filter(Boolean)
  const added = [...add].reverse().map(t => addTask(t)) // addTask prepends: the first ends on top
  update.forEach(u => updateTask(u.id, u.patch))
  toast(`${update.length ? 'Planned' : 'Added'} ${n} thing${n === 1 ? '' : 's'} from your reply`, { icon: '🌅', action: { label: 'Undo', onClick: () => { added.forEach(t => removeTask(t.id)); restoreTasks(snaps) } } })
  return true
}
