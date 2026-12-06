// feature: q-auto-backup. Weekly JSON backup into Documents/CalmHabits (Android); web only nudges monthly.
// Pure helpers are tested; the file IO below loads Capacitor lazily so tests run in plain Node.
export const KEEP = 4
export const DIR = 'CalmHabits'
export const DAY = 86400000, WEEK = 7 * DAY, MONTH = 30 * DAY
const LS = 'ch.lastBackup'
const RE = /^calm-habits-auto-\d{4}-\d{2}-\d{2}\.json$/

const pad = n => String(n).padStart(2, '0')
export const backupName = now => { const d = new Date(now); return `calm-habits-auto-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json` }
export const isBackupName = n => RE.test(n)
export const backupDue = (last, now) => !last || (now >= last && now - last >= WEEK)
/** web nag: a month since the last export, or (never exported) a month since install */
export const staleWeb = (last, now, since) => now - (last || since || now) >= MONTH
/** names beyond the newest KEEP (names sort by date); other files are never touched */
export const toPrune = names => names.filter(isBackupName).sort().slice(0, -KEEP)
export function lastLabel(last, now) {
  if (!last) return 'No backup yet'
  const a = new Date(last), b = new Date(now)
  const days = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY)
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`
}

export const getLast = () => { try { return +localStorage.getItem(LS) || 0 } catch { return 0 } }
export const markBackup = (t = Date.now()) => { try { localStorage.setItem(LS, String(t)) } catch { /* private mode */ } }
export const getSince = () => { try { let s = +localStorage.getItem('ch.installedAt'); if (!s) { s = Date.now(); localStorage.setItem('ch.installedAt', String(s)) } return s } catch { return Date.now() } }

/** Android only: write the backup and keep the newest KEEP. Throws on failure. */
export async function writeAutoBackup(json, now = Date.now()) {
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  if ((await Filesystem.checkPermissions()).publicStorage !== 'granted' && (await Filesystem.requestPermissions()).publicStorage !== 'granted') throw new Error('storage permission denied') // only prompts on Android 9 and below
  await Filesystem.writeFile({ path: `${DIR}/${backupName(now)}`, data: json, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
  markBackup(now)
  try {
    const { files } = await Filesystem.readdir({ path: DIR, directory: Directory.Documents })
    for (const n of toPrune(files.map(f => f.name))) await Filesystem.deleteFile({ path: `${DIR}/${n}`, directory: Directory.Documents }).catch(() => {})
  } catch { /* pruning is best effort */ }
}
/** true at most once a day, so a standing problem never nags on every launch */
export function oncePerDay(key, now = Date.now()) {
  try { if (now - (+localStorage.getItem(key) || 0) < DAY) return false; localStorage.setItem(key, String(now)); return true } catch { return false }
}
