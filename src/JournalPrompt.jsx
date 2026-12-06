import { useMemo } from 'react'
import { useData } from './data.jsx'
import { dayKey } from './store.js'
import { isDue, weekStartOf } from './habitStats.js'
import { journalPrompt, prependPrompt } from './journalPrompt.js'
import { useUX } from './ux.jsx'

/** one prompt drawn from today's mood, habits and focus; tapping puts it first in the entry (Undo restores) */
export default function JournalPrompt({ mood, text, setText }) {
  const { habits, habitDone, todayFocus, settings } = useData()
  const { toast } = useUX()
  const prompt = useMemo(() => {
    const today = dayKey(), due = habits.filter(h => isDue(h, today, k => habitDone(h, k), { weekStart: weekStartOf(settings) }))
    return journalPrompt({ date: today, mood, habitsDue: due.length, habitsDone: due.filter(h => habitDone(h, today)).length, focusMinutes: todayFocus })
  }, [mood, habits, habitDone, todayFocus, settings])
  if (text.trim()) return null
  const use = () => { const before = text; setText(prependPrompt(before, prompt)); toast('Prompt added', { action: { label: 'Undo', onClick: () => setText(before) } }) }
  return (
    <div className="chips jp-row" role="group" aria-label="Today's prompt">
      <span className="jp-text small">Try: {prompt}</span>
      <button type="button" className="chip small-chip" onClick={use}>Use prompt</button>
    </div>
  )
}
