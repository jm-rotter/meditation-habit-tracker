import { useEffect, useRef } from 'react'
import { isNative } from './native.js'
import { useData } from './data.jsx'
import { useUX } from './ux.jsx'
import { dayKey, parseKey } from './store.js'
import { isDue, isSkipped, weekStartOf } from './habitStats.js'
import { countOn, goalOf } from './habitAmount.js'
import { useHabitStep, useHabitToggle } from './habitToggle.js'
import { closedToday, notTodayPatch, reminderPlan, REST_CAP } from './habitReminderPlan.js'

// Per-habit reminders (native only): one-off notifications for the next 3 days, only while the habit is
// still open (see habitReminderPlan.js), answered from the notification with Done or Not today.
const LN = () => import('@capacitor/local-notifications').then(m => m.LocalNotifications)
const isHabitReminderId = id => id >= 50000 && id <= 89999

let typesReady = null
const registerTypes = ln => (typesReady ??= ln.registerActionTypes({ types: [{ id: 'HABIT', actions: [{ id: 'done', title: 'Done' }, { id: 'rest', title: 'Not today' }] }] }).catch(() => { typesReady = null }))

/** ask for notification permission (call from a user gesture, e.g. saving a reminder) */
export async function ensureReminderPermission() {
  if (!isNative) return false
  const ln = await LN()
  if ((await ln.checkPermissions().catch(() => null))?.display === 'granted') return true
  return (await ln.requestPermissions().catch(() => null))?.display === 'granted'
}

/** replace pending habit reminders with plan; clear shown ones that closed(ids) says are done with */
async function sync(plan, closed) {
  const ln = await LN()
  const pending = ((await ln.getPending())?.notifications || []).filter(n => isHabitReminderId(n.id))
  if (pending.length) await ln.cancel({ notifications: pending.map(n => ({ id: n.id })) })
  const shown = ((await ln.getDeliveredNotifications().catch(() => null))?.notifications || []).filter(n => isHabitReminderId(n.id))
  const stale = new Set(closed(shown.map(n => n.id)))
  if (stale.size) await ln.removeDeliveredNotifications({ notifications: shown.filter(n => stale.has(n.id)) }).catch(() => {})
  const now = Date.now(), next = plan.filter(x => x.at > now)
  if (!next.length || (await ln.checkPermissions())?.display !== 'granted') return
  await registerTypes(ln)
  await ln.schedule({ notifications: next.map(x => ({ id: x.id, title: 'Habit reminder', body: x.body, actionTypeId: 'HABIT', extra: { habitId: x.habitId, day: x.day }, schedule: { at: new Date(x.at), allowWhileIdle: true } })) })
}

let chain = Promise.resolve()
const syncHabitReminders = (plan, closed) => (chain = chain.then(() => sync(plan, closed)).catch(() => {}))

/** mount once (App): keeps reminders in step with habits, ticks, rest days and quiet hours (quiet = { from, to } or null),
 *  and answers the notification's Done / Not today buttons; a plain tap calls onTap */
export function useHabitReminders({ quiet, onTap }) {
  const { habits, habitDone, updateHabit, settings } = useData()
  const { toast } = useUX()
  const toggle = useHabitToggle(), step = useHabitStep(), today = dayKey()
  const plan = isNative ? reminderPlan({ habits, habitDone, isDue, now: parseKey(today), quiet, weekStart: weekStartOf(settings) }) : []
  // a tick or rest after today's reminder fired doesn't change the plan, but still clears the shown notification
  const sig = isNative ? JSON.stringify([plan, habits.filter(h => h.remind).map(h => [h.id, habitDone(h, today) || isSkipped(h, today)])]) : ''
  const ref = useRef(null)
  useEffect(() => { ref.current = { plan, habits, habitDone, updateHabit, toast, toggle, step, onTap } })
  useEffect(() => {
    if (!isNative) return
    const { plan, habits, habitDone } = ref.current
    syncHabitReminders(plan, ids => closedToday(ids, habits, habitDone, today))
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isNative) return
    let off = () => {}, dead = false
    LN().then(ln => ln.addListener('localNotificationActionPerformed', e => {
      const { habitId, day = dayKey() } = e.notification?.extra || {}
      const { habits, habitDone, updateHabit, toast, toggle, step, onTap } = ref.current, h = habits.find(x => x.id === habitId)
      if (!h) return
      if (e.actionId === 'tap') return onTap?.(h)
      if (habitDone(h, day)) return
      const g = goalOf(h), n = g && countOn(h, day) + 1
      if (e.actionId === 'done') {
        if (g) step(h, 1, day)
        else toggle(h, day)
        toast(g && n < g.n ? `${h.name} · ${n}/${g.n} ${g.unit}` : `${h.name} done`, { icon: h.icon })
      } else if (e.actionId === 'rest' && !isSkipped(h, day)) {
        const patch = notTodayPatch(h, day, k => habitDone(h, k)), prev = h.skip || {}
        if (!patch) return toast(`${REST_CAP} rest days used in the last 30 days, so ${h.name} stays open today`, { icon: h.icon })
        updateHabit(h.id, patch)
        toast(`Rest day for ${h.name}. Your streak is safe.`, { icon: '🌙', action: { label: 'Undo', onClick: () => updateHabit(h.id, { skip: prev }) } })
      }
    })).then(sub => { if (dead) sub.remove(); else off = () => sub.remove() })
    return () => { dead = true; off() }
  }, [])
}
