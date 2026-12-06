import { backupName, isBackupName, backupDue, staleWeb, toPrune, lastLabel, KEEP, WEEK, MONTH } from '../src/autoBackup.js'
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}
const D = 86400000, NOW = new Date(2026, 11, 6, 9, 0).getTime()
eq('name is dated', backupName(NOW), 'calm-habits-auto-2026-12-06.json')
eq('isBackupName yes', isBackupName('calm-habits-auto-2026-12-06.json'), true)
eq('isBackupName ignores manual exports', isBackupName('calm-habits-backup-2026-12-06.json'), false)
eq('never backed up is due', backupDue(0, NOW), true)
eq('6 days ago not due', backupDue(NOW - 6 * D, NOW), false)
eq('7 days ago due', backupDue(NOW - WEEK, NOW), true)
eq('clock moved back is not due', backupDue(NOW + D, NOW), false)
eq('web: never backed up, nag only after a month of use', staleWeb(0, NOW, NOW - 3 * D), false)
eq('web: never backed up, old install nags', staleWeb(0, NOW, NOW - 40 * D), true)
eq('web: 29 days not stale', staleWeb(NOW - 29 * D, NOW, 1), false)
eq('web: 30 days stale', staleWeb(NOW - MONTH, NOW, 1), true)
const names = ['calm-habits-auto-2026-11-01.json', 'x.txt', 'calm-habits-auto-2026-12-06.json', 'calm-habits-auto-2026-11-08.json', 'calm-habits-auto-2026-11-15.json', 'calm-habits-auto-2026-11-22.json', 'calm-habits-auto-2026-11-29.json']
eq('keep last 4, delete older, never touch others', toPrune(names), ['calm-habits-auto-2026-11-01.json', 'calm-habits-auto-2026-11-08.json'])
eq('few files: nothing to prune', toPrune(names.slice(0, 3)), [])
eq('KEEP', KEEP, 4)
eq('label never', lastLabel(0, NOW), 'No backup yet')
eq('label today', lastLabel(NOW - 3600000, NOW), 'Today')
eq('label yesterday', lastLabel(NOW - D, NOW), 'Yesterday')
eq('label days', lastLabel(NOW - 5 * D, NOW), '5 days ago')
console.log(`${fail ? 'FAILED ' + fail + ', ' : ''}${pass} passed`)
if (fail) process.exit(1)
