import { autoDone } from './habitAutoEval.js'
import { moveId } from './habitGroups.js'
import { createContext, useContext, useMemo } from 'react'
import { useStored, dayKey, streakOf, uid } from './store.js'
import { resolveVoice } from './audio.js'
import { rollForward, snoozePatch } from './taskDates.js'
import { matchEntry } from './focusLog.js'
import { addEntry, markUndone } from './autoLog.js'
import { keepSteps, mergeSamples, stepHistory } from './steps.js' // feature: q-steps-auto
import { decide, mergeQuestions } from './questions.js' // feature: q-friction

const Ctx = createContext(null)
export const useData = () => useContext(Ctx)

export const DEFAULT_SETTINGS = {
  name: '', goal: 10, theme: 'auto', lang: 'auto', voice: true, voiceName: 'af_heart', bell: true, screenGoal: 0, goalSuggestHidden: {},
  ambientVolume: 0.5, defaultAmbient: 'none', onboarded: false, autoTune: true, focusLen: 25, breakLen: 5, weekStartsMonday: true, sleepTarget: 8, habitView: 'today',
  digest: true, quiet: true, // feature: q-smart-notify (times are inferred from sleep and phone use)
}
// apps: [{ pkg, label, limit, when: 'always' | 'new' | 'batch', checks: ['HH:MM'], checkMin }] · notebook: Gemini question notebook
export const DEFAULT_BLOCKER = { enabled: false, apps: [], pauseSec: 6, allowMin: 10, strictFocus: true, notebook: false, reviewHour: 18 }

export const quadrantOf = t => (t.urgent && t.important ? 'do' : t.important ? 'plan' : t.urgent ? 'delegate' : 'drop')
export const QUADRANTS = {
  do: { title: 'Do first', hint: 'Urgent · Important', urgent: true, important: true },
  plan: { title: 'Schedule', hint: 'Not urgent · Important', urgent: false, important: true },
  delegate: { title: 'Delegate', hint: 'Urgent · Not important', urgent: true, important: false },
  drop: { title: 'Eliminate', hint: 'Not urgent · Not important', urgent: false, important: false },
}

// every persisted store: key -> default. Export/import/reset iterate over this list.
const STORES = {
  settings: ['ch.settings', DEFAULT_SETTINGS],
  sessions: ['ch.sessions', []],
  moods: ['ch.moods', {}],
  moodTags: ['ch.moodtags', {}],
  habits: ['ch.habits', []],
  tasks: ['ch.tasks', []],
  phone: ['ch.phone', { days: {}, apps: {}, overrides: {}, syncedAt: 0, steps: [], stepDays: {} }], // steps: step counter readings [{ ts, total }], stepDays: saved day totals (steps.js)
  focus: ['ch.focus', []],
  journal: ['ch.journal', []],
  programs: ['ch.programs', {}],
  badges: ['ch.badges', {}],
  blocker: ['ch.blocker', DEFAULT_BLOCKER],
  mix: ['ch.mix', { layers: { rain: 0.6 }, timer: 30 }],
  suggest: ['ch.suggest', { events: [], hidden: {} }],
  adapt: ['ch.adapt', { dismissed: {}, log: [] }],
  sleep: ['ch.sleep', {}], // feature: q-sleep · { [wakeDayKey]: { bed, wake, ms, source, confirmed } }
  goals: ['ch.goals', []], // feature: q-goals · { id, text, rule (goalParse.js), created, paused?, habitId? }
  autoLog: ['ch.autolog', {}], // feature: q-today-calm · today's automatic changes with Undo data (autoLog.js)
  questions: ['ch.questions', []], // feature: q-friction · question notebook (questions.js)
}

const listOps = set => ({
  add: x => { const item = { id: uid(), ...x }; set(l => [...l, item]); return item },
  update: (id, p) => set(l => l.map(x => (x.id === id ? { ...x, ...p } : x))),
  remove: id => set(l => l.filter(x => x.id !== id)),
})

export function DataProvider({ children }) {
  const st = {}
  for (const [name, [key, def]] of Object.entries(STORES)) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- fixed, static list of stores
    const [v, set] = useStored(key, def)
    st[name] = v; st['set' + name[0].toUpperCase() + name.slice(1)] = set
  }
  const { settings, sessions, moods, moodTags, habits, tasks, phone, focus, journal, programs, badges, blocker, mix, suggest, adapt, sleep, goals, autoLog, questions } = st
  const { setSettings, setSessions, setMoods, setMoodTags, setHabits, setTasks, setPhone, setFocus, setJournal, setPrograms, setBadges, setBlocker, setMix, setSuggest, setAdapt, setSleep, setGoals, setAutoLog, setQuestions } = st

  const value = useMemo(() => {
    const minutesByDay = {}
    for (const s of sessions) minutesByDay[s.date] = (minutesByDay[s.date] || 0) + s.minutes
    const focusByDay = {}
    for (const f of focus) focusByDay[f.date] = (focusByDay[f.date] || 0) + f.minutes
    const today = dayKey()
    const doneTaskDays = new Set(tasks.filter(t => t.doneAt).map(t => dayKey(new Date(t.doneAt))))
    const stepDays = stepHistory(phone) // feature: q-steps-auto
    return {
      settings: { ...DEFAULT_SETTINGS, ...settings, voiceName: resolveVoice(settings.voiceName) },
      blocker: { ...DEFAULT_BLOCKER, ...blocker },
      sessions, moods, moodTags, habits, tasks, minutesByDay, focusByDay, phone, focus, journal, programs, badges, mix, suggest, adapt,
      sleep, autoLog, stepDays, questions: Array.isArray(questions) ? questions : [],
      goals: Array.isArray(goals) ? goals : [],
      habitDone: (h, date) => {
        if (h.done[date]) return true
        const d = phone.days[date], goal = settings.screenGoal
        switch (h.auto) {
          case 'meditate': return (minutesByDay[date] || 0) >= 1
          case 'task': return doneTaskDays.has(date)
          case 'mood': return !!moods[date]
          case 'screen': return !!(goal > 0 && d?.available && d.totalMs <= goal * 60000)
          case 'night': return !!(d?.available && d.nightMs < 5 * 60000 && (date !== today || new Date().getHours() >= 5))
          case 'focus': return (focusByDay[date] || 0) >= 25
          case 'journal': return journal.some(j => j.date === date)
          default: return autoDone(h, { phoneDays: phone.days, sleep, steps: stepDays }, date) // feature: q-app-habits
        }
      },
      todayMinutes: minutesByDay[today] || 0,
      todayFocus: focusByDay[today] || 0,
      streak: streakOf(k => (minutesByDay[k] || 0) > 0),
    }
  }, [settings, sessions, moods, moodTags, habits, tasks, phone, focus, journal, programs, badges, blocker, mix, suggest, adapt, sleep, goals, autoLog, questions])

  const actions = useMemo(() => {
    const habitsOps = listOps(setHabits), taskOps = listOps(setTasks)
    const journalOps = listOps(setJournal)
    return {
      updateSettings: patch => setSettings(s => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) })), // feature: q-evening-shutdown (function form)
      updateBlocker: patch => setBlocker(s => ({ ...DEFAULT_BLOCKER, ...s, ...patch })),
      // feature: q-friction. question notebook (questions.js)
      addQuestions: incoming => incoming?.length && setQuestions(l => mergeQuestions(l, incoming)),
      decideQuestion: (id, status) => setQuestions(l => decide(l, id, status)),
      // feedback for the on-device habit recommender (see suggest.js)
      suggestFeedback: (type, key, habitId) => setSuggest(s => ({
        events: [...(s.events || []), { type, key, habitId, ts: Date.now() }].slice(-400),
        hidden: type === 'dismiss' ? { ...(s.hidden || {}), [key]: Date.now() } : (s.hidden || {}),
      })),
      // Undo for a Not now: the idea comes back and the dismissal stops counting
      suggestUnhide: key => setSuggest(s => {
        const { [key]: _, ...hidden } = s.hidden || {}, i = (s.events || []).findLastIndex(e => e.type === 'dismiss' && e.key === key)
        return { ...s, hidden, events: i < 0 ? s.events : s.events.filter((_, j) => j !== i) }
      }),
      // adaptive tuning (see adapt.js)
      adaptDismiss: id => setAdapt(a => ({ ...a, dismissed: { ...(a.dismissed || {}), [id]: Date.now() } })),
      adaptLog: entry => setAdapt(a => ({ ...a, log: [...(a.log || []), { ts: Date.now(), ...entry }].slice(-50) })),
      // feature: q-today-calm · record an automatic change (entry from AutoChanges.jsx) and mark one undone
      addAutoLog: e => setAutoLog(l => addEntry(l, e)),
      markAutoUndone: (day, id) => setAutoLog(l => markUndone(l, day, id)),
      setMixState: patch => setMix(s => ({ ...s, ...patch })),
      addSession: s => setSessions(list => [...list, { id: uid(), date: dayKey(), ts: Date.now(), ...s }]),
      setMood: v => setMoods(m => ({ ...m, [dayKey()]: v })),
      // feature: q-sleep
      setSleepEntry: (k, e) => setSleep(s => { const n = { ...s }; if (e) n[k] = e; else delete n[k]; return n }),
      toggleMoodTag: tag => setMoodTags(m => { const k = dayKey(), cur = m[k] || []; return { ...m, [k]: cur.includes(tag) ? cur.filter(t => t !== tag) : [...cur, tag] } }),
      addHabit: h => habitsOps.add({ done: {}, created: dayKey(), ...h }),
      updateHabit: habitsOps.update, removeHabit: habitsOps.remove,
      // feature: q-habit-grid · reorder one step; put a removed habit back where it was (Undo)
      moveHabit: (id, dir) => setHabits(l => moveId(l.map(h => h.id), id, dir).map(i => l.find(h => h.id === i))),
      restoreHabit: (h, index) => setHabits(l => [...l.slice(0, index), h, ...l.slice(index)]),
      toggleHabit: (id, date = dayKey()) => setHabits(l => l.map(h => {
        if (h.id !== id) return h
        const done = { ...h.done }, at = { ...h.at }
        if (done[date]) { delete done[date]; delete at[date] }
        else {
          done[date] = true
          if (date === dayKey()) { const n = new Date(); at[date] = n.getHours() * 60 + n.getMinutes() } // when you do it, for reminder tuning
        }
        const cutoff = dayKey(new Date(Date.now() - 60 * 864e5)) // keep ~2 months of times
        for (const k of Object.keys(at)) if (k < cutoff) delete at[k]
        return { ...h, done, at }
      })),
      /*
       * Task shape (all but id/title/done/created optional; older tasks with only urgent/important/due keep working):
       * { id, title, notes?, urgent, important,
       *   due: 'YYYY-MM-DD'|null, time: 'HH:MM'|null, remind?: boolean (reminder at due+time; treated as true unless false),
       *   repeat: null | { every: 'day'|'weekday'|'week'|'month'|'year', days?: [0..6] (week only, 0 = Sunday), n?: int >= 1 (every n units, default 1) },
       *   subtasks?: [{ id, title, done }], tags?: [string], today?: 'YYYY-MM-DD' (planned for that day),
       *   est?: number (focus rounds), mins?: number (own length in minutes, from a day plan; est wins), done, doneAt, created, completions?: [timestamp] }
       * Completing a repeating task rolls it forward instead (same id, next `due`, done stays false, subtasks unticked,
       * `today` cleared) and records the completion: its timestamp is pushed to `completions` and also set as `doneAt`,
       * so code that counts `doneAt` still sees the latest one. To count every completion use completionsOf() /
       * completedBetween() from taskDates.js. Reminders (taskReminders.js) read due + time + remind + done.
       * toggleTask/snoozeTasks return snapshots of the tasks as they were, for Undo via restoreTasks.
       */
      addTask: t => { const item = { id: uid(), done: false, created: Date.now(), ...t }; setTasks(l => [item, ...l]); return item },
      updateTask: taskOps.update, removeTask: taskOps.remove,
      /** complete / un-complete; repeating tasks roll forward. Returns { prev, next } snapshots (for Undo) */
      toggleTask: id => {
        const prev = tasks.find(t => t.id === id)
        if (!prev) return null
        const next = prev.done ? { ...prev, done: false, doneAt: null } : prev.repeat ? rollForward(prev) : { ...prev, done: true, doneAt: Date.now() }
        setTasks(l => l.map(t => (t.id === id ? next : t)))
        return { prev, next }
      },
      /** move to tomorrow: overdue/due-today dates move a day, plans move to tomorrow (see snoozePatch) */
      snoozeTasks: ids => {
        const set = new Set(ids), prev = tasks.filter(t => set.has(t.id))
        setTasks(l => l.map(t => (set.has(t.id) ? { ...t, ...snoozePatch(t) } : t)))
        return prev
      },
      planTasks: (ids, day) => { const set = new Set(ids); setTasks(l => l.map(t => (set.has(t.id) ? { ...t, today: day } : t))) },
      /** put tasks back exactly as they were (Undo); re-adds deleted ones */
      restoreTasks: snaps => setTasks(l => {
        const by = new Map(snaps.map(s => [s.id, s]))
        const kept = l.map(t => (by.has(t.id) ? by.get(t.id) : t))
        const ids = new Set(l.map(t => t.id))
        return [...snaps.filter(s => !ids.has(s.id)), ...kept]
      }),
      addFocus: f => { const item = { id: uid(), date: dayKey(), ts: Date.now(), ...f }; setFocus(l => [...l, item]); return item },
      // feature: q-focus-log. `key` is an id or the entry object itself (old backups have no id: matched by reference).
      // Callers keep the entry they removed and pass it to restoreFocus for Undo.
      updateFocus: (key, patch) => setFocus(l => l.map(f => (matchEntry(f, key) ? { ...f, ...patch } : f))),
      removeFocus: key => setFocus(l => l.filter(f => !matchEntry(f, key))),
      restoreFocus: f => setFocus(l => [...l, f]),
      addJournal: j => journalOps.add({ date: dayKey(), ts: Date.now(), ...j }), updateJournal: journalOps.update, removeJournal: journalOps.remove,
      completeProgramDay: (pid, idx) => setPrograms(p => ({ ...p, [pid]: { started: p[pid]?.started || Date.now(), done: { ...(p[pid]?.done || {}), [idx]: dayKey() } } })),
      resetProgram: pid => setPrograms(p => { const n = { ...p }; delete n[pid]; return n }),
      unlockBadges: ids => setBadges(b => { const n = { ...b }; ids.forEach(id => { n[id] ??= dayKey() }); return n }),
      // merge fresh OS usage into stored history so it outlives Android's short retention window
      // r.steps (step counter readings) may come alone: then only they are merged (feature: q-steps-auto)
      mergePhone: r => setPhone(p => {
        const { steps, stepDays } = keepSteps(mergeSamples(p.steps, r.steps), p.stepDays)
        if (!r.days) return steps === p.steps ? p : { ...p, steps, stepDays }
        const days = { ...p.days }
        for (const d of r.days) if (d.available || !days[d.date]) days[d.date] = d
        const apps = { ...p.apps }
        for (const [k, v] of Object.entries(r.apps)) apps[k] = { ...apps[k], ...v, icon: v.icon || apps[k]?.icon }
        return { ...p, days, apps, steps, stepDays, syncedAt: r.generatedAt }
      }),
      // feature: q-goals. removeGoal returns { goal, index } for Undo via restoreGoal
      addGoal: g => { const item = { id: uid(), created: Date.now(), ...g }; setGoals(l => [...(l || []), item]); return item },
      updateGoal: (id, p) => setGoals(l => (l || []).map(x => (x.id === id ? { ...x, ...p } : x))),
      removeGoal: id => { const index = goals.findIndex(x => x.id === id); setGoals(l => (l || []).filter(x => x.id !== id)); return { goal: goals[index], index } },
      restoreGoal: ({ goal, index }) => goal && setGoals(l => { const n = (l || []).filter(x => x.id !== goal.id); n.splice(Math.max(0, index), 0, goal); return n }),
      setAppCategory: (pkg, cat) => setPhone(p => ({ ...p, overrides: { ...p.overrides, [pkg]: cat } })),
      exportAll: () => JSON.stringify({ version: 2, ...Object.fromEntries(Object.keys(STORES).map(k => [k, st[k]])) }, null, 2),
      importAll: json => {
        const d = JSON.parse(json)
        if (!d || typeof d !== 'object') throw new Error('Invalid file')
        for (const k of Object.keys(STORES)) if (d[k] !== undefined) st['set' + k[0].toUpperCase() + k.slice(1)](d[k])
      },
      resetAll: () => { for (const [k, [, def]] of Object.entries(STORES)) st['set' + k[0].toUpperCase() + k.slice(1)](def); for (const k of ['ch.time', 'ch.plans', 'ch.briefReply', 'ch.lastBackup']) localStorage.removeItem(k) }, // removed stores' data and app keys go too
    }
    // st values change whenever any store changes; setters are stable
  }, [settings, sessions, moods, moodTags, habits, tasks, phone, focus, journal, programs, badges, blocker, mix, suggest, adapt, sleep, goals, autoLog, questions]) // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = useMemo(() => ({ ...value, ...actions }), [value, actions])
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>
}
