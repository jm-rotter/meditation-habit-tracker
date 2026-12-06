import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
// direct link to the newest APK attached to a GitHub release (built by .github/workflows/android.yml)
export const APK_URL = 'https://github.com/jm-rotter/meditation-habit-tracker/releases/latest/download/CalmHabits.apk'
export const RELEASES_URL = 'https://github.com/jm-rotter/meditation-habit-tracker/releases/latest'
export const isAndroidWeb = !isNative && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
const PhoneUsage = isNative ? registerPlugin('PhoneUsage') : null
const safe = p => (p ? p.catch(() => null) : Promise.resolve(null))
const AppInfo = isNative ? registerPlugin('AppInfo') : null
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch { return null } }

/**
 * Install source (AppInfoPlugin.java): 'play' | 'sideload' | 'web'. Older native builds without the plugin
 * report 'sideload'. Play builds must not offer APK downloads or updates.
 */
export const installSource = async () => (isNative ? (await safe(AppInfo.installSource()))?.source || 'sideload' : 'web')
// Sync flag for render guards: last known answer (cached across launches), refreshed once at startup.
export let isFromPlay = isNative && ls('ch.installSource') === 'play'
if (isNative) installSource().then(s => { isFromPlay = s === 'play'; ls('ch.installSource', s) })

/**
 * Phone usage (PhoneUsagePlugin.java). On web every call resolves to an empty answer.
 * getUsage(days) -> { generatedAt, apps: { [pkg]: { label, cat, system, self, icon? } }, days: [Day] }, oldest first.
 * Day: { date: 'YYYY-MM-DD', available, partial, totalMs, nightMs (00-05), unlocks, screenOns, sessions, micro,
 *   longestMs, firstOn, lastOff (ms epoch or -1), hourly: [24 ms], apps: { [pkg]: AppDay }, screenOff? }
 * AppDay: { ms, launches, firstUse? (ms epoch of first foreground time that day, or -1),
 *   hourly? ([24 ms], only for apps used over 1 min that day) }
 * screenOff?: [[startMs, endMs], ...] screen-off gaps of 20 min or more that started this day and overlap its night
 *   (before 12:00, or from 18:00 into the next morning); at most 50. Fields marked ? are missing on older builds
 *   and in older stored days: read them through the helpers in phone.js (hasTiming, firstUseOf, appHourly, longestNightGap).
 */
export const phone = {
  hasAccess: async () => (PhoneUsage ? (await PhoneUsage.hasAccess()).granted : false),
  openSettings: () => safe(PhoneUsage?.openSettings()),
  getUsage: (days = 14) => (PhoneUsage ? PhoneUsage.getUsage({ days, icons: true }) : Promise.resolve({ days: [], apps: {}, generatedAt: 0 })),
  listApps: () => (PhoneUsage ? PhoneUsage.listApps() : Promise.resolve({ apps: [] })),
}
export const keepAwake = on => { safe(PhoneUsage?.keepAwake({ on })) }

// ---- mindful app blocker (native foreground service + pause screen) ----
export const blocker = {
  status: async () => (isNative ? await PhoneUsage.blockerStatus() : { overlay: false, usage: false, running: false }),
  openOverlaySettings: () => PhoneUsage?.openOverlaySettings(),
  // cfg = blocker store + optional windows [{ pkgs, from, to, days, goal, text }] and limits [{ pkgs, minutes, days, goal, text }] (goalBlocks.js)
  configure: cfg => safe(PhoneUsage?.setBlocker(cfg)),
  stats: async () => (isNative ? (await safe(PhoneUsage.blockerStats())) || { days: {} } : { days: {} }),
  setFocusUntil: ms => safe(PhoneUsage?.setFocusUntil({ until: ms })),
}

// ---- focus timer: exact alarm + lock-screen countdown, works with the screen off ----
export const focusTimer = {
  schedule: ({ endAt, phase, label, round, breakMin }) => safe(PhoneUsage?.focusSchedule({ endAt, phase, label, round, breakMin })),
  cancel: () => safe(PhoneUsage?.focusCancel()),
  ensurePermission: async () => {
    if (!isNative) return false
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const p = await LocalNotifications.checkPermissions().catch(() => null)
    const ok = p?.display === 'granted' || (await LocalNotifications.requestPermissions().catch(() => null))?.display === 'granted'
    // Android 12+: explain "Alarms & reminders" once; without it the round-end alarm is inexact and may ring a little late
    if (ok && !ls('ch.exactAlarmAsked')) { const r = await safe(AppInfo.promptExactAlarm()); if (r?.prompted) ls('ch.exactAlarmAsked', '1') }
    return ok
  },
  /** true when the round-end alarm can ring exactly (always true on web, old Android, or builds without AppInfo) */
  exactAlarms: async () => (isNative ? (await safe(AppInfo.exactAlarmStatus()))?.granted ?? true : true),
  openAlarmSettings: () => safe(AppInfo?.openExactAlarmSettings()),
}

// ---- home-screen widget ----
export const updateWidget = data => safe(PhoneUsage?.updateWidget(data))

// ---- save a file (backup export) ----
// Android WebViews ignore <a download>, so in the app the file is written to the cache and handed
// to the share sheet (Save to Files / Drive / send to yourself). Browsers get a normal download.
export async function saveFile(name, text, mime = 'application/json') {
  if (isNative) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [uri], dialogTitle: 'Save your backup' })
    return
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

// ---- share ----
export async function shareText(text) {
  if (isNative) {
    const { Share } = await import('@capacitor/share')
    return Share.share({ text, dialogTitle: 'Share' }).catch(() => {})
  }
  if (navigator.share) return navigator.share({ text }).catch(() => {})
  await navigator.clipboard?.writeText(text)
}

// ---- app shell: back button, deep links (calmhabits://...), status bar ----
export async function initNative({ onBack, onLink }) {
  if (!isNative) return () => {}
  const { App } = await import('@capacitor/app')
  const subs = []
  subs.push(await App.addListener('backButton', () => { if (!onBack()) App.minimizeApp() }))
  subs.push(await App.addListener('appUrlOpen', e => onLink(e.url)))
  const launch = await App.getLaunchUrl().catch(() => null)
  if (launch?.url) onLink(launch.url)
  return () => subs.forEach(s => s.remove())
}
export async function setStatusBar(dark) {
  if (!isNative) return
  const { StatusBar, Style } = await import('@capacitor/status-bar')
  StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {})
  StatusBar.setBackgroundColor({ color: dark ? '#141a3a' : '#f3efe8' }).catch(() => {})
}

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

// ---- on-device AI (LocalAIPlugin.java: Qwen2.5-1.5B via LiteRT-LM, downloaded on request) ----
const LocalAI = isNative ? registerPlugin('LocalAI') : null
let genSeq = 0
export const localAI = {
  available: isNative,
  status: async () => (LocalAI ? await LocalAI.status().catch(() => ({ state: 'none', supported: false })) : { state: 'none', supported: false, web: true }),
  download: wifiOnly => LocalAI.download({ wifiOnly }),
  cancelDownload: () => safe(LocalAI?.cancelDownload()),
  deleteModel: () => safe(LocalAI?.deleteModel()),
  warmUp: () => safe(LocalAI?.warmUp()),
  stop: () => safe(LocalAI?.stop()),
  setGpuAllowed: on => safe(LocalAI?.setGpuAllowed({ on })),
  onStatus: async fn => (LocalAI ? LocalAI.addListener('aiStatus', fn) : { remove() {} }),
  /** stream an answer: onDelta(textSoFar) is called as tokens arrive; resolves with the full text */
  async generate({ system, history = [], prompt, temperature = 0.7, maxChars = 4000, session }, onDelta) {
    if (!LocalAI) throw new Error('On-device AI needs the Android app')
    const id = `g${++genSeq}`
    let text = ''
    const sub = await LocalAI.addListener('aiToken', e => { if (e.id === id) { text += e.delta; onDelta?.(text) } })
    try {
      const r = await LocalAI.generate({ id, system, history, prompt, temperature, maxChars, session })
      return r?.text ?? text
    } finally { sub.remove() }
  },
}

// ---- calendar, read-only (CalendarPlugin.java: CalendarContract.Instances, visible calendars, max 100) ----
// Events are never stored or sent anywhere; see calendar.js. On web every call resolves to "no access".
const CalendarP = isNative ? registerPlugin('Calendar') : null
export const calendar = {
  available: isNative,
  /** { granted } */
  status: async () => (CalendarP ? (await safe(CalendarP.status())) || { granted: false } : { granted: false }),
  /**
   * events({ from, to }) (ms epoch, at most 7 days) -> [{ id, title, start, end, allDay, color? ('#RRGGBB') }].
   * All-day events start/end at UTC midnight (Android's convention); toAgendaItems() maps them to local days.
   */
  events: async (from, to) => (CalendarP ? (await safe(CalendarP.events({ from, to })))?.events || [] : []),
  /** asks for READ_CALENDAR (built-in Capacitor requestPermissions, alias 'calendar'); resolves true if granted */
  request: async () => (CalendarP ? (await safe(CalendarP.requestPermissions({ permissions: ['calendar'] })))?.calendar === 'granted' : false),
}
