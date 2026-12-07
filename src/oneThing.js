// "One thing for next week": picks a single suggested habit (pure, no React).
// ideas: suggestHabits() output (ranked). rate: schedule-aware habit rate of the week (0..1) or null.
// A rough week (<50% kept) puts tiny habits first and stretch ones last; personal ideas (with a data-based reason) lead each group.
// shown: the key the Habits Idea card offers now (ideaCardPicks()[0]); it is never repeated here.
import { dayKey } from './store.js'
import { suggestHabits } from './suggest.js'
import { autoBlocks, weekTotals } from './timelog.js'
import { liveHidden } from './habitIdea.js'

const group = (i, rough) => (rough ? (i.size === 'tiny' ? 0 : i.size === 'stretch' ? 2 : 1) : 0)

export const oneLine = s => (/^.*?[.!?](?=\s|$)/.exec(s || '') || [s || ''])[0]

export function oneThingOrder({ ideas, rate }) {
  const rough = rate != null && rate < 0.5
  return (ideas || []).map((i, at) => ({ i, at, g: group(i, rough) * 2 + (i.personal ? 0 : 1) }))
    .sort((a, b) => a.g - b.g || a.at - b.at).map(x => x.i)
}

/** { idea, reason, more } for the skip-th pick (wraps), or null when there is nothing to suggest */
export function pickOneThing({ ideas, rate, skip = 0, shown = null }) {
  const order = oneThingOrder({ ideas: (ideas || []).filter(i => i.key !== shown), rate })
  if (!order.length) return null
  const idea = order[skip % order.length]
  return { idea, reason: oneLine(idea.why), more: order.length > 1 }
}

/** The Habits Idea card's suggestion picks, top first: the same suggestHabits call as InferCard.jsx, read-only.
 *  d: useData() state; A: phone analyze() for the last 7 days. */
export const ideaCardPicks = (d, A, today = dayKey()) => suggestHabits({
  habits: d.habits, habitDone: d.habitDone, A, sessions: d.sessions, moods: d.moods, moodTags: d.moodTags, tasks: d.tasks, focus: d.focus, journal: d.journal,
  timeWeek: weekTotals([...d.time, ...autoBlocks(d.sessions)]), settings: d.settings, learn: { ...d.suggest, hidden: liveHidden(d.suggest?.hidden) }, seed: today,
}).slice(0, 3)
