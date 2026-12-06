import { isNative } from './native.js'
import { DIGEST_ID, DAYS, digestPlan } from './digest.js'

// The daily digest (native only): the next week's mornings as one-off local notifications, so each
// day's text matches that day. Re-synced whenever the data behind it changes and on every app open.
// Ids DIGEST_ID .. DIGEST_ID + DAYS - 1 (4102–4108).
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
const IDS = Array.from({ length: DAYS }, (_, i) => ({ id: DIGEST_ID + i }))

/** turn the digest on (asks for permission) or off; resolves false when notifications are blocked */
export async function setDigest(on) {
  if (!isNative) return false
  const ln = await LN()
  if (!on) return true
  if ((await ln.checkPermissions().catch(() => null))?.display === 'granted') return true
  return (await ln.requestPermissions().catch(() => null))?.display === 'granted'
}

async function sync(input) {
  const ln = await LN()
  await ln.cancel({ notifications: IDS })
  const plan = digestPlan(input)
  if (!plan.length || (await ln.checkPermissions())?.display !== 'granted') return
  await ln.schedule({ notifications: plan.map(p => ({ id: p.id, title: p.title, body: p.body, extra: { digest: true }, schedule: { at: p.at, allowWhileIdle: true } })) })
}

let chain = Promise.resolve()
/** cancel the pending digests and schedule the next week's from { settings, tasks, habits, goals, sleep, habitDone } */
export function syncDigest(input) {
  if (!isNative) return chain
  return (chain = chain.then(() => sync({ ...input, now: new Date() })).catch(() => {}))
}
