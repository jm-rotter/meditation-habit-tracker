import { useState } from 'react'
import { useData } from './data.jsx'
import { dayKey, useStored } from './store.js'
import { localAI } from './native.js'
import { parseIdeas, prompts, useLocalAI } from './ai.js'
import { HABIT_COLORS } from './content.js'
import { useUX } from './ux.jsx'
import { tr } from './i18n.js'

/** Habit ideas written by the on-device coach: one source of the Habits Idea card. It writes by itself at most once a day. */
export function useAIIdeas() {
  const d = useData()
  const ai = useLocalAI()
  const { toast } = useUX()
  const [ideas, setIdeas] = useStored('ch.aiideas', [])
  const [tried, setTried] = useStored('ch.aiideasDay', null)
  const [busy, setBusy] = useState(false)
  const [hush, setHush] = useState(false)
  const have = n => d.habits.some(h => h.name.toLowerCase() === n.toLowerCase())
  const list = ai.ready ? ideas.filter(x => !have(x.name)) : []

  const write = async () => {
    if (busy) return
    setBusy(true); setTried(dayKey())
    try {
      const p = prompts.habitIdeas(d, d.habits.map(h => h.name))
      const out = await localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature, maxChars: 900 })
      const fresh = parseIdeas(out).filter(x => !have(x.name))
      setIdeas(l => [...fresh.map((x, i) => ({ ...x, id: `${Date.now()}${i}`, color: HABIT_COLORS[(l.length + i) % HABIT_COLORS.length] })), ...l].slice(0, 9))
    } catch { /* no ideas this time: the card moves on */ }
    setBusy(false)
  }
  const add = x => {
    const h = d.addHabit({ name: x.name, icon: x.icon, color: x.color, auto: null, source: 'ai' })
    setIdeas(l => l.filter(y => y.id !== x.id))
    toast(tr("Added {x_name}", { x_name: x.name }), { icon: x.icon, action: { label: 'Undo', onClick: () => { d.removeHabit(h.id); setIdeas(l => [x, ...l]) } } })
  }
  const drop = x => { setIdeas(l => l.filter(y => y.id !== x.id)); return () => setIdeas(l => [x, ...l]) }
  /** Not now on the coach slot: no writing today, and a slow or hung write stops holding the card. */
  const skip = () => { const t0 = tried; setTried(dayKey()); setHush(true); return () => { setTried(t0); setHush(false) } }
  return { list, busy, coach: ai.ready && !hush && (busy || tried !== dayKey()), write, add, drop, skip }
}
