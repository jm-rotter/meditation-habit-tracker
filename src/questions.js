// Question notebook (feature: q-friction). Pure. Opening Gemini shows a notebook instead (NotebookActivity.java);
// the questions saved there come here and wait for the evening, when each is asked or let go.
//   question: { id, at (ms), text, status: 'open' | 'asked' | 'dropped', decidedAt? }
import { dayKey } from './store.js'

const KEEP_DAYS = 60

/** questions from the native notebook, merged by id; anything decided more than 60 days ago goes */
export function mergeQuestions(list, incoming, now = Date.now()) {
  const have = new Set((list || []).map(q => q.id))
  const add = (incoming || [])
    .filter(q => q?.id && typeof q.text === 'string' && q.text.trim() && !have.has(q.id))
    .map(q => ({ id: q.id, at: +q.at || now, text: q.text.trim(), status: q.status === 'asked' ? 'asked' : 'open', ...(q.status === 'asked' ? { decidedAt: +q.at || now } : {}) }))
  const cut = now - KEEP_DAYS * 864e5
  return [...(list || []), ...add].filter(q => q.status === 'open' || (q.decidedAt || q.at) >= cut).sort((a, b) => a.at - b.at)
}

export const openQuestions = list => (list || []).filter(q => q.status === 'open')

/** show the review from reviewHour on, or any time something saved before today is still waiting */
export function reviewDue(list, now = new Date(), reviewHour = 18) {
  const open = openQuestions(list)
  if (!open.length) return false
  const today = dayKey(now)
  return now.getHours() >= reviewHour || open.some(q => dayKey(new Date(q.at)) !== today)
}

export const decide = (list, id, status, now = Date.now()) => (list || []).map(q => (q.id === id ? { ...q, status, decidedAt: now } : q))

/** the last `days` days: how many were saved, asked and let go */
export function questionStats(list, now = Date.now(), days = 7) {
  const since = now - days * 864e5, recent = (list || []).filter(q => q.at >= since)
  return {
    saved: recent.length,
    asked: recent.filter(q => q.status === 'asked').length,
    dropped: recent.filter(q => q.status === 'dropped').length,
  }
}
