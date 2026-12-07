// The one Idea card under the Habits board: which idea comes next, and what "Not now" hides. Pure, no React.
export const NOT_NOW_DAYS = 7

/** Hidden suggestion keys still within their week, from { key: hiddenAtMs }. */
export const liveHidden = (hidden, now = Date.now()) =>
  Object.fromEntries(Object.entries(hidden || {}).filter(([, ts]) => now - ts < NOT_NOW_DAYS * 864e5))

/** Ideas in the order they're offered: inference, the slip check-in, catalog suggestions, AI ideas.
 *  coach: the on-device model is ready, so with no AI ideas yet the last slot asks it to write some. */
export const ideaQueue = ({ infer = [], slip = null, picks = [], ai = [], coach = false }) => [
  ...infer.map(d => ({ src: 'infer', key: d.key, data: d })),
  ...(slip ? [{ src: 'slip', key: `slip:${slip.id}`, data: slip }] : []),
  ...picks.map(d => ({ src: 'pick', key: d.key, data: d })),
  ...ai.map(d => ({ src: 'ai', key: `ai:${d.id}`, data: d })),
  ...(coach && !ai.length ? [{ src: 'coach', key: 'coach' }] : []),
]
