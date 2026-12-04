import { createContext, useContext, useMemo } from 'react'
import { useStored, dayKey, streakOf, uid } from './store.js'
import { resolveVoice } from './audio.js'

const Ctx = createContext(null)
export const useData = () => useContext(Ctx)

export const DEFAULT_SETTINGS = {
  name: '', goal: 10, theme: 'auto', voice: true, voiceName: 'af_heart', bell: true, reminder: false, reminderTime: '08:00', screenGoal: 0,
  ambientVolume: 0.5, defaultAmbient: 'none', onboarded: false,
}

export const quadrantOf = t => (t.urgent && t.important ? 'do' : t.important ? 'plan' : t.urgent ? 'delegate' : 'drop')
export const QUADRANTS = {
  do: { title: 'Do first', hint: 'Urgent · Important', urgent: true, important: true },
  plan: { title: 'Schedule', hint: 'Not urgent · Important', urgent: false, important: true },
  delegate: { title: 'Delegate', hint: 'Urgent · Not important', urgent: true, important: false },
  drop: { title: 'Eliminate', hint: 'Not urgent · Not important', urgent: false, important: false },
}

export function DataProvider({ children }) {
  const [settings, setSettings] = useStored('ch.settings', DEFAULT_SETTINGS)
  const [sessions, setSessions] = useStored('ch.sessions', [])
  const [moods, setMoods] = useStored('ch.moods', {})
  const [habits, setHabits] = useStored('ch.habits', [])
  const [tasks, setTasks] = useStored('ch.tasks', [])
  const [time, setTime] = useStored('ch.time', [])
  const [phone, setPhone] = useStored('ch.phone', { days: {}, apps: {}, overrides: {}, syncedAt: 0 })

  const value = useMemo(() => {
    const minutesByDay = {}
    for (const s of sessions) minutesByDay[s.date] = (minutesByDay[s.date] || 0) + s.minutes
    const today = dayKey()
    const doneTaskDays = new Set(tasks.filter(t => t.doneAt).map(t => dayKey(new Date(t.doneAt))))
    return {
      settings: { ...DEFAULT_SETTINGS, ...settings, voiceName: resolveVoice(settings.voiceName) },
      sessions, moods, habits, tasks, minutesByDay, phone, time,
      habitDone: (h, date) => {
        if (h.done[date]) return true
        const d = phone.days[date], goal = settings.screenGoal
        switch (h.auto) {
          case 'meditate': return (minutesByDay[date] || 0) >= 1
          case 'task': return doneTaskDays.has(date)
          case 'mood': return !!moods[date]
          case 'screen': return !!(goal > 0 && d?.available && d.totalMs <= goal * 60000)
          case 'night': return !!(d?.available && d.nightMs < 5 * 60000 && (date !== today || new Date().getHours() >= 5))
          default: return false
        }
      },
      todayMinutes: minutesByDay[today] || 0,
      streak: streakOf(k => (minutesByDay[k] || 0) > 0),
    }
  }, [settings, sessions, moods, habits, tasks, phone, time])

  const actions = useMemo(() => ({
    updateSettings: patch => setSettings(s => ({ ...s, ...patch })),
    addSession: (s) => setSessions(list => [...list, { id: uid(), date: dayKey(), ts: Date.now(), ...s }]),
    setMood: v => setMoods(m => ({ ...m, [dayKey()]: v })),
    addHabit: h => setHabits(l => [...l, { id: uid(), done: {}, created: dayKey(), ...h }]),
    updateHabit: (id, p) => setHabits(l => l.map(h => (h.id === id ? { ...h, ...p } : h))),
    removeHabit: id => setHabits(l => l.filter(h => h.id !== id)),
    toggleHabit: (id, date = dayKey()) => setHabits(l => l.map(h => {
      if (h.id !== id) return h
      const done = { ...h.done }
      if (done[date]) delete done[date]; else done[date] = true
      return { ...h, done }
    })),
    addBlock: b => setTime(l => [...l, { id: uid(), ...b }]),
    updateBlock: (id, p) => setTime(l => l.map(b => (b.id === id ? { ...b, ...p } : b))),
    removeBlock: id => setTime(l => l.filter(b => b.id !== id)),
    startActivity: cat => setTime(l => [...l.map(b => (b.end == null ? { ...b, end: Date.now() } : b)), { id: uid(), cat, start: Date.now(), end: null }]),
    stopActivity: () => setTime(l => l.map(b => (b.end == null ? { ...b, end: Date.now() } : b))),
    addTask: t => setTasks(l => [{ id: uid(), done: false, created: Date.now(), ...t }, ...l]),
    updateTask: (id, p) => setTasks(l => l.map(t => (t.id === id ? { ...t, ...p } : t))),
    removeTask: id => setTasks(l => l.filter(t => t.id !== id)),
    toggleTask: id => setTasks(l => l.map(t => (t.id === id ? { ...t, done: !t.done, doneAt: t.done ? null : Date.now() } : t))),
    // merge fresh OS usage into stored history so it outlives Android's short retention window
    mergePhone: r => setPhone(p => {
      const days = { ...p.days }
      for (const d of r.days) if (d.available || !days[d.date]) days[d.date] = d
      const apps = { ...p.apps }
      for (const [k, v] of Object.entries(r.apps)) apps[k] = { ...apps[k], ...v, icon: v.icon || apps[k]?.icon }
      return { ...p, days, apps, syncedAt: r.generatedAt }
    }),
    setAppCategory: (pkg, cat) => setPhone(p => ({ ...p, overrides: { ...p.overrides, [pkg]: cat } })),
    exportAll: () => JSON.stringify({ version: 1, settings, sessions, moods, habits, tasks, phone, time }, null, 2),
    importAll: json => {
      const d = JSON.parse(json)
      if (!d || typeof d !== 'object') throw new Error('Invalid file')
      if (d.settings) setSettings(d.settings)
      if (Array.isArray(d.sessions)) setSessions(d.sessions)
      if (d.moods) setMoods(d.moods)
      if (Array.isArray(d.habits)) setHabits(d.habits)
      if (Array.isArray(d.tasks)) setTasks(d.tasks)
      if (d.phone) setPhone(d.phone)
      if (Array.isArray(d.time)) setTime(d.time)
    },
    resetAll: () => { setSettings(DEFAULT_SETTINGS); setSessions([]); setMoods({}); setHabits([]); setTasks([]); setTime([]); setPhone({ days: {}, apps: {}, overrides: {}, syncedAt: 0 }) },
  }), [settings, sessions, moods, habits, tasks, phone, time, setSettings, setSessions, setMoods, setHabits, setTasks, setTime, setPhone])

  const ctx = useMemo(() => ({ ...value, ...actions }), [value, actions])
  return <Ctx.Provider value={ctx}>{children}</Ctx.Provider>
}
