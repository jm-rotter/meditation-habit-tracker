// Pure helpers for a focus session: the recap numbers, parked-thought titles, and the setup preset.

/** totals for this session: focus entries logged since `startedAt` for the same task (or none) */
export function sessionSummary({ focus = [], startedAt = 0, taskId = '' } = {}) {
  let minutes = 0, rounds = 0, early = 0
  for (const f of focus) {
    if (!(f.ts >= startedAt) || (f.taskId || '') !== (taskId || '')) continue
    minutes += f.minutes || 0
    if (f.completed) rounds++; else early++
  }
  return { minutes, rounds, early }
}

/** a task title from what was typed: one line, trimmed, at most 120 characters ('' = nothing to park) */
export const parkedTitle = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)

/** index of the preset with this focus length, or 3 (Custom) when none match; no saved length -> 0 */
export function presetIndexFor(len, presets) {
  if (len == null) return 0
  const i = presets.findIndex(p => p[0] === len)
  return i >= 0 ? i : 3
}
