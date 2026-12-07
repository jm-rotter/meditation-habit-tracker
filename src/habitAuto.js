// How a habit can complete itself from data the app already has
export const AUTO_TYPES = {
  meditate: { label: 'Meditation', hint: 'Done when you meditate (any length)' },
  screen: { label: 'Screen limit', hint: 'Done on days you stay under your daily phone limit' },
  night: { label: 'Phone-free night', hint: 'Done when you don’t use your phone 12–5 am' },
  task: { label: 'Do-first task', hint: 'Done when you complete any task' },
  mood: { label: 'Mood check-in', hint: 'Done when you log your mood' },
  focus: { label: 'Focus 25 min', hint: 'Done after 25+ minutes of focus sessions' },
  journal: { label: 'Journal', hint: 'Done when you write a journal entry' },
  app: { label: 'Use an app', hint: 'Done when you use the app for your target minutes' },
  limit: { label: 'App limit', hint: 'Done on days you use the app less than your minutes' },
  off: { label: 'Phone down by', hint: 'Done when your phone stays down from this time until midnight' },
  sleep: { label: 'Sleep', hint: 'Done when you sleep at least your target hours' },
  wake: { label: 'Up by', hint: 'Done when your phone first wakes before this time' },
  steps: { label: 'Walk', hint: 'Done when you walk your target steps' }, // Android with a step sensor only (StepsField.jsx)
}
