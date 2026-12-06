// Daily journal prompt drawn from your own day: pure, deterministic from the date, no network.
const POOLS = {
  low: ['What would feel kind to yourself right now?', 'What is weighing on you, and what is one small thing within your control?', 'What do you need more of, or less of, today?', 'Who or what could make tonight a little easier?'],
  good: ['What went better than expected today?', 'What do you want to remember about this day?', 'What helped you feel this good, and how could you repeat it?', 'Who contributed to your good day, and what would you tell them?'],
  done: ['You showed up for your habits. What made it easier today?', 'Which habit felt best to finish, and why?', 'What did you do today that your future self will thank you for?', 'What does keeping your promises to yourself feel like?'],
  missed: ['Some habits are still open. What got in the way, with no judgement?', 'What is the smallest version of tomorrow\'s habits you could do?', 'What did you choose instead today, and was it worth it?', 'What would make your habits fit today more easily?'],
  focus: ['You did some focused work. What did you make progress on?', 'What helped you concentrate today?', 'What deserves your focus first tomorrow?'],
  generic: ['What is on your mind right now?', 'What is one thing you are grateful for today?', 'How are you, really, right now?']
}
export const PROMPT_COUNT = Object.values(POOLS).reduce((a, p) => a + p.length, 0)

const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

/** the pool: mood (low 1-2, good 4-5) wins, then habits, then focus time, else generic */
export function journalPrompt({ date = '', mood, habitsDone = 0, habitsDue = 0, focusMinutes = 0 } = {}) {
  const pool = mood && mood <= 2 ? POOLS.low : mood && mood >= 4 ? POOLS.good
    : habitsDue > 0 ? (habitsDone >= habitsDue ? POOLS.done : POOLS.missed)
    : focusMinutes > 0 ? POOLS.focus : POOLS.generic
  return pool[hash(date) % pool.length]
}

/** insert the prompt as the entry's first line, keeping anything already written */
export const prependPrompt = (text, prompt) => `${prompt}\n\n${text || ''}`
