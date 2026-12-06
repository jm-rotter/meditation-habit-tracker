// Quick Add suggestions drawn from existing tasks (done ones too): pure, on-device, no store.
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** up to `limit` past tasks matching what is typed (title words start with it), most used then most recent */
export function quickSuggest(query, tasks, limit = 3) {
  const q = norm(query)
  if (q.length < 2) return []
  const seen = new Map()
  for (const t of tasks || []) {
    const n = norm(t?.title)
    if (!n || n === q || !(n.startsWith(q) || n.includes(' ' + q))) continue
    const s = seen.get(n)
    if (!s) seen.set(n, { n: 1, newest: t })
    else { s.n++; if ((t.created || 0) > (s.newest.created || 0)) s.newest = t }
  }
  return [...seen.values()]
    .sort((a, b) => b.n - a.n || (b.newest.created || 0) - (a.newest.created || 0))
    .slice(0, limit)
    .map(({ newest: t }) => ({ title: t.title, tags: t.tags || [], est: t.est ?? null, repeat: t.repeat ?? null }))
}

/** existing tags matching the #word being typed at the end of the text, most used first */
export function quickTags(text, tasks, limit = 3) {
  const m = /(?:^|\s)#([^\s#]*)$/.exec(text || '')
  if (!m) return []
  const p = norm(m[1])
  const typed = new Set((String(text).match(/#[^\s#]+/g) || []).map(x => norm(x.slice(1))))
  const uses = new Map()
  for (const t of tasks || []) for (const g of t?.tags || []) uses.set(g, (uses.get(g) || 0) + 1)
  return [...uses].filter(([g]) => norm(g).startsWith(p) && norm(g) !== p && !typed.has(norm(g)))
    .sort((a, b) => b[1] - a[1]).slice(0, limit).map(([g]) => g)
}

/** what followed the title in the typed text (date words), so a picked suggestion keeps them; '' if the title isn't first */
export function titleRest(text, title) {
  const s = String(text || '')
  if (!title || !s.toLowerCase().startsWith(title.toLowerCase())) return ''
  return s.slice(title.length).replace(/\s*#\S*/g, '').replace(/\s+$/, '')
}
