import { isNative } from './native.js'
import { DIGEST_ID, DAYS, digestPlan } from './digest.js'

// The morning brief (native only): the next 3 mornings as one-off local notifications, so each
// day's text matches that day. Re-synced whenever the data behind it changes and on every app open.
// Ids DIGEST_ID .. DIGEST_ID + DAYS - 1 (4102–4104).
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
const IDS = Array.from({ length: DAYS }, (_, i) => ({ id: DIGEST_ID + i }))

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

async function sync(input) {
  const ln = await LN()
  await ln.cancel({ notifications: IDS })
  const plan = digestPlan(input)
  if (!plan.length || (await ln.checkPermissions())?.display !== 'granted') return
  await ln.schedule({ notifications: plan.map(p => ({ id: p.id, title: p.title, body: p.body, extra: { digest: true }, schedule: { at: p.at, allowWhileIdle: true } })) })
}

let chain = Promise.resolve()
/** cancel the pending digests and schedule the next 3 days from { settings, tasks, habits, goals, sleep, phoneDays, habitDone } */
export function syncDigest(input) {
  if (!isNative) return chain
  return (chain = chain.then(() => sync({ ...input, now: new Date() })).catch(() => {}))
}
