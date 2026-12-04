import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
const PhoneUsage = isNative ? registerPlugin('PhoneUsage') : null

export const phone = {
  hasAccess: async () => (await PhoneUsage.hasAccess()).granted,
  openSettings: () => PhoneUsage.openSettings(),
  getUsage: (days = 14) => PhoneUsage.getUsage({ days, icons: true }),
}
export const keepAwake = on => { PhoneUsage?.keepAwake({ on }).catch(() => {}) }

// ---- daily reminder (native local notification) ----
const REMINDER_ID = 4101
export async function setReminder(enabled, time) {
  if (!isNative) return false
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] })
  if (!enabled) return true
  const perm = await LocalNotifications.requestPermissions()
  if (perm.display !== 'granted') return false
  const [hour, minute] = time.split(':').map(Number)
  await LocalNotifications.schedule({
    notifications: [{
      id: REMINDER_ID, title: 'Time to pause 🧘', body: 'A few quiet minutes are waiting for you.',
      schedule: { on: { hour, minute }, allowWhileIdle: true },
    }],
  })
  return true
}
