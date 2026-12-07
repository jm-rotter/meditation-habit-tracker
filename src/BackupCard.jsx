// feature: q-auto-backup
import { useEffect, useRef, useState } from 'react'
import { useData } from './data.jsx'
import { isNative, saveFile } from './native.js'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'
import { backupDue, getLast, getSince, lastLabel, markBackup, oncePerDay, staleWeb, writeAutoBackup } from './autoBackup.js'
import { tr } from './i18n.js'

/** Mounted once in the app shell: Android backs up weekly in the background, never blocking start. */
export function useAutoBackup() {
  const { exportAll } = useData()
  const { toast } = useUX()
  const ex = useRef(exportAll); ex.current = exportAll
  useEffect(() => {
    getSince()
    if (!isNative) {
      if (staleWeb(getLast(), Date.now(), getSince()) && oncePerDay('ch.backupNag')) toast(tr("It has been a month since your last backup. Save a copy in Settings."), { icon: '💾' })
      return
    }
    if (!backupDue(getLast(), Date.now())) return
    const t = setTimeout(() => writeAutoBackup(ex.current()).catch(() => oncePerDay('ch.backupFail') && toast(tr("Weekly backup could not be saved. Try Back up now in Settings."), { icon: '⚠️' })), 5000)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function BackupCard() {
  const { exportAll, importAll } = useData()
  const { toast } = useUX()
  const file = useRef()
  const [last, setLast] = useState(getLast)
  const now = Date.now()
  const nag = !isNative && staleWeb(last, now, getSince())

  const backUp = async () => {
    try {
      if (isNative) await writeAutoBackup(exportAll())
      else { await saveFile(`calm-habits-backup-${new Date().toISOString().slice(0, 10)}.json`, exportAll()); markBackup() }
      setLast(getLast()); toast(isNative ? tr("Backed up to Documents/CalmHabits") : tr("Backup saved"), { icon: '✅' })
    } catch (e) { if (!/cancel/i.test(e?.message || '')) toast(tr("Could not save the backup. Check free space and try again."), { icon: '⚠️' }) }
  }
  const restore = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return
    const before = exportAll()
    try { importAll(await f.text()); toast(tr("Backup restored"), { icon: '✅', action: { label: 'Undo', onClick: () => importAll(before) } }) }
    catch { toast(tr("That file is not a Daylily backup"), { icon: '⚠️' }) }
  }

  return (
    <div className="backup-card">
      <div className="row-between"><div><b>{lastLabel(last, now)}</b>
        <div className="muted small">{isNative ? tr("Backs up every week, keeps the last 4") : nag ? tr("It has been a month. Save a copy to keep your data safe.") : tr("Save a copy to move to another device")}</div></div></div>
      <div className="btn-row">
        <button type="button" className={nag ? 'primary grow' : 'ghost grow'} onClick={backUp}><Icon name="download" size={18} /> {tr("Back up now")}</button>
        <button type="button" className="ghost grow" onClick={() => file.current.click()}><Icon name="upload" size={18} /> {tr("Restore")}</button>
        <input ref={file} type="file" accept="application/json" hidden onChange={restore} />
      </div>
    </div>
  )
}
