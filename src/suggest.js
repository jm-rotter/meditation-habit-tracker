/**
 * On-device habit recommender. Nothing leaves the phone.
 *
 * Every idea in CATALOG carries topic tags. A small Bayesian model keeps a Beta(α, β) "affinity" per tag,
 * learned from what you do:
 *   - adding a suggestion          → α += 1.5 for its tags
 *   - dismissing a suggestion      → β += 1.5
 *   - removing a habit you added   → β += 2   (it didn't stick)
 *   - how often you keep a habit   → α += 4·rate, β += 4·(1 − rate) (scaled by how long you've had it, up to 14 days)
 * Older feedback fades (≈ 2-month half-life). Ideas are ranked by Thompson sampling: each tag's affinity
 * is drawn from its posterior, so strong preferences dominate while uncertain areas still get explored.
 * On top of that come signals from your own data (phone use, mood tags, time of day, sleep, tasks…),
 * each with a personal "why".
 */
import { fmtDur } from './phone.js'
import { HABIT_COLORS } from './content.js'
import { addDays, dayKey } from './store.js'
import { habitWeek } from './weeklyStats.js'

export const TAGS = {
  mind: '🧠 Mind', body: '💪 Body', sleep: '😴 Sleep', phone: '📵 Less phone', focus: '🎯 Focus', social: '💬 People',
  food: '🥗 Food', learn: '📚 Learning', home: '🏡 Home', money: '💰 Money', creative: '🎨 Creative', nature: '🌳 Outdoors',
}
const TIME_TAGS = ['morning', 'evening']

// size: tiny (≤2 min) | normal | stretch (ambitious)
const CATALOG = [
  // mind
  { key: 'meditate', icon: '🧘', name: 'Meditate for 5 minutes', auto: 'meditate', tags: ['mind'], why: 'Start small: five minutes a day. It checks itself off when you finish a session.' },
  { key: 'breathe', icon: '🌬️', name: 'One minute of slow breathing', tags: ['mind', 'tiny'], size: 'tiny', why: 'The smallest possible calm habit. Hard to skip.' },
  { key: 'mood', icon: '🙂', name: 'Daily mood check-in', auto: 'mood', tags: ['mind', 'tiny'], size: 'tiny', why: 'Logging how you feel shows what actually helps. It tracks itself.' },
  { key: 'gratitude', icon: '🙏', name: 'Name three good things', tags: ['mind', 'evening'], why: 'A short gratitude note is a gentle, proven mood lift.' },
  { key: 'journal', icon: '✍️', name: 'Journal for 3 minutes', auto: 'journal', tags: ['mind', 'creative', 'evening'], why: 'Clears your head and builds self-awareness. Tracks itself.' },
  { key: 'winddown', icon: '🌙', name: 'Evening wind-down', tags: ['mind', 'sleep', 'evening'], why: 'A fixed cue before bed tells your brain the day is over.' },
  { key: 'intention', icon: '🧭', name: 'Set one intention for the day', tags: ['mind', 'focus', 'morning', 'tiny'], size: 'tiny', why: 'One sentence each morning steers the whole day.' },
  { key: 'bodyscan', icon: '🫧', name: 'Body scan before sleep', tags: ['mind', 'sleep', 'evening'], why: 'Releases tension and makes falling asleep easier.' },
  { key: 'med15', icon: '🪷', name: 'Meditate for 15 minutes', auto: 'meditate', tags: ['mind'], size: 'stretch', why: 'A deeper daily practice for when five minutes feels easy.' },
  { key: 'selfkind', icon: '💗', name: 'Say one kind thing to yourself', tags: ['mind', 'tiny'], size: 'tiny', why: 'Self-compassion makes every other habit easier to restart.' },
  // body
  { key: 'water', icon: '💧', name: 'Drink a glass of water on waking', tags: ['body', 'food', 'morning', 'tiny'], size: 'tiny', why: 'A tiny anchor habit that most people can keep.' },
  { key: 'move20', icon: '🏃', name: 'Move for 20 minutes', tags: ['body', 'nature'], why: 'Daily movement lifts mood, focus and sleep.' },
  { key: 'stretch', icon: '🤸', name: 'Stretch for 5 minutes', tags: ['body', 'tiny'], size: 'tiny', why: 'Undoes hours of sitting in a few minutes.' },
  { key: 'pushups', icon: '💪', name: '10 push-ups', tags: ['body', 'tiny'], size: 'tiny', why: 'Small strength work, done daily, adds up fast.' },
  { key: 'steps', icon: '👟', name: 'Walk 8,000 steps', tags: ['body', 'nature'], why: 'Walking is the easiest exercise to keep up long-term.' },
  { key: 'workout', icon: '🏋️', name: 'Work out for 30 minutes', tags: ['body'], size: 'stretch', why: 'Strength or cardio, three or more times a week.' },
  { key: 'stairs', icon: '🪜', name: 'Take the stairs', tags: ['body', 'tiny'], size: 'tiny', why: 'Exercise hidden inside your normal day.' },
  { key: 'posture', icon: '🧍', name: 'Stand up every hour', tags: ['body', 'focus'], why: 'Breaks long sitting and refreshes your attention.' },
  { key: 'yoga', icon: '🧘‍♀️', name: '10 minutes of yoga', tags: ['body', 'mind', 'morning'], why: 'Movement and calm in one short session.' },
  // sleep
  { key: 'sleep7', icon: '😴', name: 'Aim for 7+ hours of sleep', tags: ['sleep'], why: 'Sleep is the habit that makes all the others easier.' },
  { key: 'bedtime', icon: '🛏️', name: 'Same bedtime every night', tags: ['sleep', 'evening'], why: 'A steady schedule improves sleep quality more than extra hours.' },
  { key: 'nocaffeine', icon: '☕', name: 'No caffeine after 2 pm', tags: ['sleep', 'food'], why: 'Caffeine stays in your system for 6+ hours.' },
  { key: 'phonebed', icon: '🔌', name: 'Charge your phone outside the bedroom', tags: ['sleep', 'phone', 'evening'], why: 'The simplest way to stop late-night scrolling.' },
  { key: 'night', icon: '📵', name: 'Phone-free after midnight', auto: 'night', tags: ['sleep', 'phone', 'evening'], why: 'Protects your sleep. Tracks itself from your phone use.' },
  { key: 'sunlight', icon: '☀️', name: 'Get morning daylight', tags: ['sleep', 'nature', 'morning'], why: 'Morning light sets your body clock for better sleep tonight.' },
  // phone
  { key: 'screen', icon: '⏱️', name: 'Stay under your screen-time limit', auto: 'screen', tags: ['phone'], why: 'Set a daily limit and the app tracks it for you.' },
  { key: 'nosocialam', icon: '🌅', name: 'No social media before 10 am', tags: ['phone', 'morning', 'focus'], why: 'A calm morning protects your focus.' },
  { key: 'first30', icon: '📴', name: 'Phone-free first 30 minutes', tags: ['phone', 'morning'], why: 'Start the day on your terms, not your notifications.' },
  { key: 'meals', icon: '🍽️', name: 'Phone-free meals', tags: ['phone', 'food', 'social'], why: 'Taste your food and be with the people around you.' },
  { key: 'notif', icon: '🔕', name: 'Check messages at set times', tags: ['phone', 'focus'], why: 'Batching cuts constant checking and context switching.' },
  { key: 'greyscale', icon: '⚫', name: 'Greyscale screen after 9 pm', tags: ['phone', 'sleep', 'evening'], why: 'A dull screen is a lot less tempting to scroll.' },
  { key: 'appcap', icon: '🎯', name: 'Cap your top app at 45 minutes', tags: ['phone'], why: 'Put a fence around your biggest time sink.' },
  // focus
  { key: 'focus', icon: '🎯', name: 'Focus for 25 minutes', auto: 'focus', tags: ['focus'], why: 'One focus round a day. Tracks itself from the focus timer.' },
  { key: 'dofirst', icon: '✅', name: 'Finish one Do-first task', auto: 'task', tags: ['focus'], why: 'Doing one important thing daily keeps the matrix clear.' },
  { key: 'plantomorrow', icon: '🗓️', name: 'Plan tomorrow in 5 minutes', tags: ['focus', 'evening'], why: 'A nightly look keeps “important” from becoming “urgent”.' },
  { key: 'frog', icon: '🐸', name: 'Hardest task first', tags: ['focus', 'morning'], why: 'Tackle the hardest thing while your energy is highest.' },
  { key: 'deep2', icon: '🧠', name: 'Two hours of deep work', tags: ['focus'], size: 'stretch', why: 'Protected, distraction-free time for your most important work.' },
  { key: 'inbox0', icon: '📥', name: 'Clear your inbox', tags: ['focus', 'home'], why: 'An empty inbox means nothing is quietly nagging you.' },
  { key: 'desk', icon: '🗂️', name: 'Tidy your desk before stopping', tags: ['focus', 'home', 'evening', 'tiny'], size: 'tiny', why: 'A clean start makes tomorrow easier to begin.' },
  // learning / creative
  { key: 'read', icon: '📖', name: 'Read 10 pages', tags: ['learn', 'evening'], why: 'A screen-free way to wind down and keep learning.' },
  { key: 'language', icon: '🗣️', name: 'Practise a language for 10 minutes', tags: ['learn'], why: 'Ten minutes daily beats an hour once a week.' },
  { key: 'podcast', icon: '🎧', name: 'Learn something new on a walk', tags: ['learn', 'body', 'nature'], why: 'Pair learning with movement.' },
  { key: 'flashcards', icon: '🃏', name: 'Review flashcards', tags: ['learn', 'focus', 'tiny'], size: 'tiny', why: 'Spaced repetition makes knowledge stick.' },
  { key: 'draw', icon: '🎨', name: 'Draw or doodle for 10 minutes', tags: ['creative'], why: 'Making something by hand is restful and satisfying.' },
  { key: 'music', icon: '🎸', name: 'Practise an instrument', tags: ['creative', 'learn'], why: 'Short daily practice is how skill compounds.' },
  { key: 'write', icon: '📝', name: 'Write 200 words', tags: ['creative', 'learn'], why: 'A small daily output builds a writing habit.' },
  // people
  { key: 'reachout', icon: '💬', name: 'Message a friend or family member', tags: ['social', 'tiny'], size: 'tiny', why: 'Small, regular contact keeps relationships warm.' },
  { key: 'call', icon: '📞', name: 'Call someone you care about', tags: ['social'], why: 'Voice beats text for feeling connected.' },
  { key: 'kind', icon: '🤝', name: 'Do one kind thing', tags: ['social', 'mind'], why: 'Kindness lifts your mood as much as theirs.' },
  { key: 'familymeal', icon: '🍲', name: 'Share a meal with someone', tags: ['social', 'food'], why: 'Shared meals are one of the strongest wellbeing habits.' },
  // food
  { key: 'veg', icon: '🥗', name: 'Eat a vegetable with every meal', tags: ['food', 'body'], why: 'An easy rule that improves your diet without counting anything.' },
  { key: 'cook', icon: '🍳', name: 'Cook at home', tags: ['food', 'home', 'money'], why: 'Healthier, cheaper, and a nice way to switch off.' },
  { key: 'nosnack', icon: '🍎', name: 'Swap a snack for fruit', tags: ['food', 'tiny'], size: 'tiny', why: 'One small swap a day adds up.' },
  { key: 'breakfast', icon: '🥣', name: 'Eat breakfast', tags: ['food', 'morning'], why: 'Steadier energy and focus through the morning.' },
  // home / money / outdoors
  { key: 'tidy10', icon: '🧺', name: '10-minute tidy', tags: ['home', 'evening'], why: 'A calm space makes for a calm mind.' },
  { key: 'makebed', icon: '🛌', name: 'Make your bed', tags: ['home', 'morning', 'tiny'], size: 'tiny', why: 'A tiny first win to start the day.' },
  { key: 'spend', icon: '💰', name: 'Log what you spent', tags: ['money', 'tiny'], size: 'tiny', why: 'Awareness alone cuts impulse spending.' },
  { key: 'nospend', icon: '🧾', name: 'No-spend day', tags: ['money'], size: 'stretch', why: 'A pause that shows what you really need.' },
  { key: 'outside', icon: '🌳', name: 'Spend 15 minutes outside', tags: ['nature', 'mind'], why: 'Time outdoors lowers stress and lifts mood.' },
  { key: 'plants', icon: '🪴', name: 'Water the plants', tags: ['home', 'nature', 'tiny'], size: 'tiny', why: 'A small caring ritual.' },
]

// infer tags for habits the user wrote themselves, so the model learns from those too
const KEYWORDS = [
  [/meditat|mindful|breath|calm|gratitud|grateful|journal|reflect|pray/i, 'mind'],
  [/run|walk|gym|workout|exercis|yoga|stretch|push|squat|swim|bike|cycl|sport|step|move/i, 'body'],
  [/sleep|bed|nap|wake|rest/i, 'sleep'],
  [/phone|screen|social|instagram|tiktok|youtube|scroll|app/i, 'phone'],
  [/focus|study|work|task|plan|deep|code|homework|revise|review/i, 'focus'],
  [/friend|family|call|message|text|mum|mom|dad|partner|kind/i, 'social'],
  [/eat|food|water|drink|veg|fruit|cook|meal|breakfast|sugar|coffee|caffeine|snack/i, 'food'],
  [/read|book|learn|language|course|lesson|flashcard|podcast/i, 'learn'],
  [/tidy|clean|bed|laundry|dish|chore|room|desk/i, 'home'],
  [/money|spend|budget|save|saving/i, 'money'],
  [/draw|paint|write|music|guitar|piano|sing|art|creat|photo/i, 'creative'],
  [/outside|outdoor|nature|sun|park|garden|plant|walk/i, 'nature'],
]
const catalogByKey = Object.fromEntries(CATALOG.map(c => [c.key, c]))
export const tagsOf = h => {
  const c = h.suggestKey && catalogByKey[h.suggestKey]
  if (c) return c.tags.filter(t => TAGS[t])
  const s = new Set(); for (const [re, t] of KEYWORDS) if (re.test(h.name || '')) s.add(t)
  return [...s]
}

// ---- tiny seeded RNG + normal sampler (deterministic within a session, so the list doesn't jump around) ----
function rng(seed) {
  let a = 0; for (const ch of String(seed)) a = (Math.imul(a ^ ch.charCodeAt(0), 2654435761) >>> 0)
  return () => { a = (a + 0x6D2B79F5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())

const DAY = 864e5
/** schedule-aware keep rate of a habit over the 14 days before today (null if due fewer than 3 times) */
function keepRate(h, habitDone) {
  const keys = i => Array.from({ length: 7 }, (_, j) => dayKey(addDays(new Date(), -(i + 7 - j))))
  const [a, b] = [keys(0), keys(7)].map(k => habitWeek([h], habitDone, k).perHabit[0])
  const days = a.due + b.due
  return days < 3 ? null : { rate: (a.done + b.done) / days, days }
}

/** Posterior per tag from feedback + how well current habits are kept. */
export function learnModel({ habits, habitDone, learn = {} }) {
  const m = Object.fromEntries(Object.keys(TAGS).map(t => [t, { a: 2, b: 2 }]))
  const bump = (tags, da, db) => tags.forEach(t => { if (m[t]) { m[t].a += da; m[t].b += db } })
  const now = Date.now(), ids = new Set(habits.map(h => h.id))
  for (const e of learn.events || []) {
    const c = catalogByKey[e.key]; if (!c) continue
    const w = Math.pow(0.5, (now - e.ts) / (60 * DAY)) // fade old feedback
    if (e.type === 'add') { bump(c.tags, 1.5 * w, 0); if (e.habitId && !ids.has(e.habitId)) bump(c.tags, 0, 2 * w) } // added then removed: didn't stick
    if (e.type === 'dismiss') bump(c.tags, 0, 1.5 * w)
  }
  const kept = []
  for (const h of habits) {
    const k = habitDone && keepRate(h, habitDone); if (!k) continue
    const w = (k.days / 14) * 4
    bump(tagsOf(h), k.rate * w, (1 - k.rate) * w)
    kept.push({ h, ...k })
  }
  const n = Object.values(m).reduce((s, x) => s + x.a + x.b - 4, 0)
  return { m, kept, n }
}

/** Top learned interests, for the "Tuned to you" line. */
export function topInterests(model, max = 3) {
  return Object.entries(model.m).filter(([, v]) => v.a + v.b > 6 && v.a / (v.a + v.b) > 0.6)
    .sort((x, y) => y[1].a / (y[1].a + y[1].b) - x[1].a / (x[1].a + x[1].b)).slice(0, max).map(([t]) => TAGS[t])
}

/** Correlate mood tags with mood: which parts of life go with your better days. */
export function moodLinks(moods, moodTags) {
  const days = Object.keys(moods); if (days.length < 6) return []
  const MAP = { Exercise: 'body', Sleep: 'sleep', Friends: 'social', Family: 'social', Nature: 'nature', Food: 'food', Study: 'focus', Work: 'focus', 'Alone time': 'mind', 'Screen time': 'phone' }
  const out = []
  for (const [tag, cat] of Object.entries(MAP)) {
    const withT = days.filter(k => (moodTags[k] || []).includes(tag)).map(k => moods[k])
    const without = days.filter(k => !(moodTags[k] || []).includes(tag)).map(k => moods[k])
    if (withT.length < 3 || without.length < 3) continue
    const diff = withT.reduce((a, b) => a + b, 0) / withT.length - without.reduce((a, b) => a + b, 0) / without.length
    if (tag === 'Screen time' ? diff <= -0.4 : diff >= 0.4) out.push({ tag, cat, diff })
  }
  return out
}

/**
 * Ranked habit ideas.
 * ctx: { habits, habitDone, A (phone analysis), sessions, moods, moodTags, tasks, focus, journal, timeWeek [{key,totals}], settings, learn, seed, limit }
 */
export function suggestHabits(ctx) {
  const { habits, habitDone, A, sessions = [], moods = {}, moodTags = {}, tasks = [], focus = [], journal = [], timeWeek = [], settings = {}, learn = {}, seed = dayKey(), limit = 24 } = ctx
  const boost = {}, why = {}, extra = {}
  const sig = (key, b, text, more) => { boost[key] = (boost[key] || 0) + b; if (text && (!why[key] || b >= 1)) why[key] = text; if (more) extra[key] = { ...extra[key], ...more } }
  const tagBoost = {}, tagWhy = {}
  const tsig = (tag, b, text) => { tagBoost[tag] = (tagBoost[tag] || 0) + b; if (text && !tagWhy[tag]) tagWhy[tag] = text }

  // meditation
  const last14 = sessions.filter(s => Date.now() - s.ts < 14 * DAY)
  if (last14.length < 4) sig('meditate', 1, last14.length ? `You meditated ${last14.length} time${last14.length > 1 ? 's' : ''} in two weeks. A small daily slot builds the routine.` : null)
  else if (last14.length >= 10 && last14.reduce((s, x) => s + x.minutes, 0) / last14.length < 12) sig('med15', 0.8, `You've meditated ${last14.length} times in two weeks. Ready to go a little deeper?`)
  if (last14.length >= 4 && last14.filter(s => new Date(s.ts).getHours() >= 19).length / last14.length > 0.6) sig('winddown', 1, 'Most of your sessions are in the evening. Make it a fixed cue right before bed.')

  // phone
  if (A?.haveData) {
    if (A.nightAvgMs > 10 * 60000) { sig('night', 1.4, `You average ${fmtDur(A.nightAvgMs)} of phone use between midnight and 5 am.`); sig('phonebed', 0.9, `${fmtDur(A.nightAvgMs)} of late-night phone use a day. Keeping the charger elsewhere removes the temptation.`) }
    if (!settings.screenGoal && A.avgDaily > 2 * 3600000) {
      const goal = Math.max(60, Math.floor((A.avgDaily * 0.8) / 3600000 * 2) / 2 * 60)
      sig('screen', 1.3, `You average ${fmtDur(A.avgDaily)} a day. This sets a limit about 20% lower and tracks it for you.`, { name: `Stay under ${fmtDur(goal * 60000)} of screen time`, setGoal: goal })
    }
    const social = A.categories?.find(c => c.cat === 'Social')
    if (social && social.share > 0.25) sig('nosocialam', 1.2, `Social apps are ${Math.round(social.share * 100)}% of your phone time. A calm morning protects your focus.`)
    if (A.microShare > 0.3) { sig('first30', 1, `${Math.round(A.microShare * 100)}% of your screen-ons are quick checks under 30 seconds.`); sig('notif', 0.7, 'Lots of quick checks: batching messages breaks the loop.') }
    const top = A.apps?.[0]
    if (top && top.msPerDay > 75 * 60000 && !['Productivity', 'Wellbeing', 'Utilities'].includes(top.cat)) sig('appcap', 1.2, `${top.label} takes ${fmtDur(top.msPerDay)} a day, your biggest single use of time.`, { name: `Cap ${top.label} at 45 minutes` })
    if (A.avgDaily > 4 * 3600000) tsig('phone', 0.4)
  }

  // mood
  const recent = Object.entries(moods).sort().slice(-10).map(([, v]) => v)
  if (recent.length >= 4 && recent.reduce((a, b) => a + b, 0) / recent.length < 3) { sig('gratitude', 1.1, 'Your recent mood check-ins trend low. A short gratitude note is a gentle, proven lift.'); sig('outside', 0.6, 'Your mood has been low lately. Time outside is one of the fastest lifts.') }
  if (recent.length < 3) sig('mood', 0.7)
  for (const l of moodLinks(moods, moodTags)) {
    tsig(l.cat, Math.min(0.9, Math.abs(l.diff) * 0.6), l.tag === 'Screen time'
      ? `On days you tag “Screen time”, your mood averages ${Math.abs(l.diff).toFixed(1)} points lower.`
      : `On days you tag “${l.tag}”, your mood averages ${l.diff.toFixed(1)} points higher.`)
  }

  // tasks + focus
  const overdue = tasks.filter(t => !t.done && t.due && t.due < dayKey()).length
  const doFirst = tasks.filter(t => !t.done && t.urgent && t.important).length
  if (overdue >= 2 || doFirst >= 3) sig('dofirst', 1.2, `${overdue ? `${overdue} overdue` : `${doFirst} urgent & important`} tasks are waiting. Doing one daily keeps the matrix clear.`)
  if (tasks.length >= 3) sig('plantomorrow', 0.6, 'You use the priority matrix. A nightly look keeps “important” from becoming “urgent”.')
  const focus14 = focus.filter(f => Date.now() - f.ts < 14 * DAY)
  if (focus14.length >= 5) sig('deep2', 0.5, `You've done ${focus14.length} focus rounds in two weeks. Try protecting a longer block.`)
  else if (focus14.length >= 1) sig('focus', 0.7, `You've started using the focus timer. A daily round turns it into a habit.`)
  if (journal.length >= 3 && !habits.some(h => h.auto === 'journal')) sig('journal', 0.8, `You've written ${journal.length} journal entries. Make it a daily habit and it tracks itself.`)

  // day log
  const logged = timeWeek.filter(d => Object.keys(d.totals).length)
  if (logged.length >= 3) {
    const avg = cat => logged.reduce((s, d) => s + (d.totals[cat] || 0), 0) / logged.length
    if (avg('Exercise') < 20 * 60000) { sig('move20', 1, `Your time log shows only ${fmtDur(avg('Exercise'))} of exercise a day.`); tsig('body', 0.3) }
    const sleep = avg('Sleep'); if (sleep > 0 && sleep < 7 * 3600000) { sig('sleep7', 1.2, `You've logged about ${fmtDur(sleep)} of sleep a night.`); tsig('sleep', 0.4) }
    if (avg('Work / Study') > 6 * 3600000) sig('posture', 0.6, `You log ${fmtDur(avg('Work / Study'))} of work/study a day. Short breaks keep you sharp.`)
    if (avg('Social') < 15 * 60000) tsig('social', 0.3, 'Your time log shows little time with people.')
  }

  // chronotype: when you actually do things
  const stamps = [...sessions.map(s => s.ts), ...focus.map(f => f.ts), ...journal.map(j => j.ts), ...tasks.map(t => t.doneAt)].filter(Boolean).filter(t => Date.now() - t < 30 * DAY)
  let rhythm = null
  if (stamps.length >= 8) {
    const am = stamps.filter(t => new Date(t).getHours() < 12).length / stamps.length
    rhythm = am > 0.6 ? 'morning' : am < 0.35 ? 'evening' : null
  }

  // how well current habits stick → size of the next one
  const model = learnModel({ habits, habitDone, learn })
  const rates = model.kept.map(k => k.rate)
  const overall = rates.length >= 2 ? rates.reduce((a, b) => a + b, 0) / rates.length : null
  const anchor = model.kept.filter(k => k.rate >= 0.7).sort((a, b) => b.rate - a.rate)[0]

  // ---- score every idea ----
  const r = rng(seed)
  const sample = {}
  for (const [t, { a, b }] of Object.entries(model.m)) {
    const mean = a / (a + b), sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)))
    sample[t] = Math.min(1, Math.max(0, mean + sd * 0.5 * gauss(r)))
  }
  const hidden = learn.hidden || {}
  const have = c => habits.some(h => h.suggestKey === c.key || (c.auto && h.auto === c.auto) || h.name.toLowerCase() === (extra[c.key]?.name || c.name).toLowerCase())

  const scored = CATALOG.filter(c => !hidden[c.key] && !have(c)).map(c => {
    const topics = c.tags.filter(t => TAGS[t])
    const learned = topics.length ? topics.reduce((s, t) => s + (sample[t] - 0.5) * 2, 0) / topics.length : 0
    let score = 0.2 + (boost[c.key] || 0) + learned * 1.3 + r() * 0.15
    let reason = why[c.key]
    for (const t of topics) if (tagBoost[t]) { score += tagBoost[t]; if (!reason && tagWhy[t]) reason = tagWhy[t] }
    if (rhythm && c.tags.includes(rhythm)) { score += 0.3; if (!reason) reason = `You're most active in the ${rhythm}s, so this fits your rhythm.` }
    if (rhythm && c.tags.includes(rhythm === 'morning' ? 'evening' : 'morning')) score -= 0.1
    if (overall != null && overall < 0.45 && c.size === 'tiny') { score += 0.6; if (!why[c.key]) reason = `You're keeping ${Math.round(overall * 100)}% of your habits right now. Something this small is easy to win.` }
    if (overall != null && overall < 0.45 && c.size === 'stretch') score -= 0.8
    if (overall != null && overall > 0.8 && c.size === 'stretch') { score += 0.5; if (!why[c.key]) reason = `You keep ${Math.round(overall * 100)}% of your habits. Ready for a bigger one?` }
    if (anchor && !why[c.key] && topics.some(t => tagsOf(anchor.h).includes(t)) && (c.size === 'tiny' || c.tags.some(t => TIME_TAGS.includes(t)))) {
      score += 0.25; reason = `Stack it on “${anchor.h.name}” (kept ${Math.round(anchor.rate * 100)}% of days): do it right after.`
    }
    const liked = topics.filter(t => { const { a, b } = model.m[t]; return a + b > 6 && a / (a + b) > 0.62 })
    if (!reason && liked.length) reason = `You tend to stick with ${liked.map(t => TAGS[t].split(' ').slice(1).join(' ').toLowerCase()).join(' and ')} habits. ${c.why}`
    return { ...c, ...extra[c.key], why: reason || c.why, score, personal: !!reason }
  })
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((s, i) => ({ ...s, color: HABIT_COLORS[i % HABIT_COLORS.length] }))
}
