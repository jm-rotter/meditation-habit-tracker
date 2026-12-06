// What the app did on its own today, kept as data so each change can be undone later (even after a restart).
// log = { [day]: [{ id, kind, text, prev: [{ store: 'tasks'|'focus'|'settings'|'habits', id?, fields }], undone }] }
// kind: 'roll' | 'reslot' | 'plan' | 'focus' | 'tune'. prev holds the old field values; fields null = it didn't exist (remove it).

const MAX = 20

/** the log with entry added to its day; earlier days drop out, at most 20 a day (newest kept) */
export function addEntry(log, { id, day, kind, text, prev = [] }) {
  const e = { id: id || Math.random().toString(36).slice(2), kind, text, prev, undone: false }
  return { [day]: [...(log?.[day] || []), e].slice(-MAX) }
}

export const entriesFor = (log, day) => log?.[day] || []

export const markUndone = (log, day, id) => ({ ...log, [day]: entriesFor(log, day).map(e => (e.id === id ? { ...e, undone: true } : e)) })

/** the old values of the fields a patch is about to change (missing -> null, so it survives JSON) */
export function prevOf(store, item, patch) {
  const fields = Object.fromEntries(Object.keys(patch).map(k => [k, item?.[k] ?? null]))
  return store === 'settings' ? { store, fields } : { store, id: item?.id, fields }
}

/** put back what an entry changed, through useData() actions */
export function undoEntry(e, d) {
  if (e.undone) return
  for (const p of e.prev) {
    if (p.store === 'focus' && !p.fields) d.removeFocus(p.id)
    else if (p.store === 'tasks') d.updateTask(p.id, p.fields)
    else if (p.store === 'settings') d.updateSettings(p.fields)
    else if (p.store === 'habits') d.updateHabit(p.id, p.fields)
  }
}

/** the toast for changes made together: one says itself, more are counted */
export const batchText = l => (l.length === 1 ? l[0].text : `${l.length} things done for you`)

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const fmtMin = m => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`)

/** Today's line: 'moved 2 tasks, logged 50m focus' (undone changes left out); '' when nothing stands */
export function lineFor(entries, focus = []) {
  const live = entries.filter(e => !e.undone), ids = kinds => new Set(live.filter(e => kinds.includes(e.kind)).flatMap(e => e.prev.map(p => p.id)))
  const part = {
    moved: () => { const n = ids(['roll', 'reslot']).size; return n && `moved ${plural(n, 'task')}` },
    planned: () => { const n = ids(['plan']).size; return n && `planned ${plural(n, 'task')}` },
    focus: () => { const s = ids(['focus']), m = Math.round(focus.filter(f => s.has(f.id)).reduce((a, f) => a + f.minutes, 0)); return m > 0 && `logged ${fmtMin(m)} focus` },
    tune: () => { const n = live.filter(e => e.kind === 'tune').length; return n && `tuned ${plural(n, 'setting')}` },
  }
  const group = { roll: 'moved', reslot: 'moved', plan: 'planned', focus: 'focus', tune: 'tune' }
  return [...new Set(live.map(e => group[e.kind]))].map(k => part[k]?.()).filter(Boolean).join(', ')
}
