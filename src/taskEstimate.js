// How long a task really takes, learned from the focus log (pure, no React). A repeating task learns
// from its own earlier occurrences; any other task from 3+ finished tasks like it (a shared tag or
// 2+ shared title words). Focus already spent on this task is taken off, so the plan fits what's left.

const MIN_SIMILAR = 3, FLOOR = 15
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'onto', 'this', 'that', 'about', 'some', 'our', 'your', 'my'])

/** distinct meaningful lowercase words of a title (3+ letters, no filler words) */
export const titleWords = s => [...new Set(String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !STOP.has(w)))]

const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const mins = x => Math.max(0, Number(x?.minutes) || 0)

/** focus entries by task id, and the finished tasks that can teach (with their total focus) */
export function historyIndex({ focus = [], tasks = [] } = {}) {
  const byTask = new Map()
  for (const x of focus || []) if (x?.taskId && mins(x)) { const l = byTask.get(x.taskId); l ? l.push(x) : byTask.set(x.taskId, [x]) }
  const teachers = []
  for (const t of tasks || []) {
    if (!t?.done || !byTask.has(t.id)) continue
    const total = byTask.get(t.id).reduce((s, x) => s + mins(x), 0)
    teachers.push({ id: t.id, tags: new Set(t.tags || []), words: titleWords(t.title), total })
  }
  return { byTask, teachers }
}

/** a repeating task's earlier occurrences: focus summed between completions; the rest is this occurrence */
function own(t, list) {
  const ends = [...(t.completions?.length ? t.completions : t.doneAt ? [t.doneAt] : [])].sort((a, b) => a - b)
  const per = new Map()
  let spent = 0
  for (const x of list) {
    const end = ends.find(e => x.ts <= e)
    if (end == null) spent += mins(x)
    else per.set(end, (per.get(end) || 0) + mins(x))
  }
  return { totals: [...per.values()], spent }
}

/**
 * learned length of `task`: { mins (rounded to 5, at least 15), n (how many it learned from),
 * from: 'own' | 'similar', left (focus already spent was taken off) }, or null without enough history.
 * `idx` = historyIndex({ focus, tasks }); pass it in when estimating many tasks.
 */
export function learnedFrom(task, idx) {
  if (!task) return null
  const list = idx.byTask.get(task.id) || []
  let totals = [], from = 'similar', spent = list.reduce((s, x) => s + mins(x), 0)
  if (task.repeat && list.length) {
    const o = own(task, list)
    if (o.totals.length) { totals = o.totals; spent = o.spent; from = 'own' }
  }
  if (!totals.length) {
    const tags = task.tags || [], words = titleWords(task.title)
    totals = idx.teachers.filter(x => x.id !== task.id && (tags.some(g => x.tags.has(g)) || x.words.filter(w => words.includes(w)).length >= 2)).map(x => x.total)
    if (totals.length < MIN_SIMILAR) return null
  }
  const m = Math.max(FLOOR, median(totals) - spent)
  return { mins: Math.max(FLOOR, Math.round(m / 5) * 5), n: totals.length, from, left: spent > 0 }
}

export const learned = (task, ctx) => learnedFrom(task, historyIndex(ctx))
export const learnedMinutes = (task, ctx) => learned(task, ctx)?.mins ?? null

/** Map task id -> learned minutes for every open task that has enough history */
export function learnedMap(ctx) {
  const idx = historyIndex(ctx), out = new Map()
  for (const t of ctx?.tasks || []) if (t && !t.done) { const l = learnedFrom(t, idx); if (l) out.set(t.id, l.mins) }
  return out
}
