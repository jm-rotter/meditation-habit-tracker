// "One thing for next week": picks a single suggested habit (pure, no React).
// ideas: suggestHabits() output (ranked). rate: schedule-aware habit rate of the week (0..1) or null.
// A rough week (<50% kept) puts tiny habits first and stretch ones last; personal ideas (with a data-based reason) lead each group.

const group = (i, rough) => (rough ? (i.size === 'tiny' ? 0 : i.size === 'stretch' ? 2 : 1) : 0)

export const oneLine = s => (/^.*?[.!?](?=\s|$)/.exec(s || '') || [s || ''])[0]

export function oneThingOrder({ ideas, rate }) {
  const rough = rate != null && rate < 0.5
  return (ideas || []).map((i, at) => ({ i, at, g: group(i, rough) * 2 + (i.personal ? 0 : 1) }))
    .sort((a, b) => a.g - b.g || a.at - b.at).map(x => x.i)
}

/** { idea, reason, more } for the skip-th pick (wraps), or null when there is nothing to suggest */
export function pickOneThing({ ideas, rate, skip = 0 }) {
  const order = oneThingOrder({ ideas, rate })
  if (!order.length) return null
  const idea = order[skip % order.length]
  return { idea, reason: oneLine(idea.why), more: order.length > 1 }
}
