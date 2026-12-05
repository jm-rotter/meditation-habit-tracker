/**
 * The on-device AI coach: prompt building and a status hook. The model runs on the phone
 * (see native.js → localAI and LocalAIPlugin.java); nothing here talks to a server.
 */
import { useCallback, useEffect, useState } from 'react'
import { localAI } from './native.js'
import { dayKey, lastDays } from './store.js'
import { MOODS } from './content.js'
import { quadrantOf, useData } from './data.jsx'

export const COACH_NAME = 'Calm'

export const SYSTEM = `You are ${COACH_NAME}, a warm, practical wellbeing and productivity coach inside the Calm Habits app.
Rules: be concise (under 120 words unless asked for more). Be specific to the user's data below when it helps. Be kind, never preachy or judgmental. Suggest small, concrete next steps. Plain text only: short paragraphs or lines starting with "- ". No headings, no markdown bold. You are not a doctor or therapist: for medical issues or crisis, gently suggest professional help.`

const fmtM = m => (m >= 60 ? `${Math.floor(m / 60)}h${Math.round(m % 60) ? ` ${Math.round(m % 60)}m` : ''}` : `${Math.round(m)}m`)

/** A compact, factual summary of the last week, fed to the model as context. */
export function digest(d) {
  const days = lastDays(7), today = dayKey()
  const lines = []
  const now = new Date()
  lines.push(`Now: ${now.toLocaleDateString('en', { weekday: 'long' })} ${now.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}.${d.settings.name ? ` User's name: ${d.settings.name}.` : ''}`)
  const med = days.reduce((s, k) => s + (d.minutesByDay[k] || 0), 0), medDays = days.filter(k => d.minutesByDay[k] > 0).length
  lines.push(`Meditation last 7 days: ${fmtM(med)} on ${medDays} days (goal ${d.settings.goal} min/day). Today: ${fmtM(d.todayMinutes)}.`)
  const foc = days.reduce((s, k) => s + (d.focusByDay[k] || 0), 0)
  if (foc) lines.push(`Focus sessions last 7 days: ${fmtM(foc)}. Today: ${fmtM(d.todayFocus)}.`)
  if (d.habits.length) {
    const hs = d.habits.slice(0, 8).map(h => `${h.name} (${days.filter(k => d.habitDone(h, k)).length}/7${d.habitDone(h, today) ? ', done today' : ''})`)
    lines.push(`Habits, days kept this week: ${hs.join('; ')}.`)
  } else lines.push('No habits set up yet.')
  const moods = days.map(k => d.moods[k]).filter(Boolean)
  if (moods.length) {
    const avg = moods.reduce((a, b) => a + b, 0) / moods.length
    const tags = {}; days.forEach(k => (d.moodTags[k] || []).forEach(t => { tags[t] = (tags[t] || 0) + 1 }))
    const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t)
    lines.push(`Mood (1-5) average ${avg.toFixed(1)} over ${moods.length} check-ins${d.moods[today] ? `, today ${MOODS[d.moods[today] - 1][1]}` : ''}${top.length ? `; often tagged: ${top.join(', ')}` : ''}.`)
  }
  const open = d.tasks.filter(t => !t.done)
  if (open.length) {
    const doFirst = open.filter(t => quadrantOf(t) === 'do').slice(0, 3).map(t => t.title)
    lines.push(`Open tasks: ${open.length}${doFirst.length ? `. Urgent & important: ${doFirst.join('; ')}` : ''}.`)
  }
  const pd = days.map(k => d.phone.days[k]).filter(x => x?.available)
  if (pd.length) lines.push(`Phone screen time: ${fmtM(pd.reduce((s, x) => s + x.totalMs, 0) / pd.length / 60000)} a day on average.`)
  const plans = (d.plans || []).filter(p => p.date === today && !p.done && p.end > Date.now()).slice(0, 3)
  if (plans.length) lines.push(`Still planned today: ${plans.map(p => `${new Date(p.start).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })} ${p.title}`).join('; ')}.`)
  return lines.join('\n')
}

export const prompts = {
  chat: (d) => `${SYSTEM}\n\nWhat you know about the user (from the app, on their phone):\n${digest(d)}`,

  habitIdeas: (d, avoid) => ({
    system: `You suggest habits. Reply with JSON only, no other text.`,
    prompt: `About the user:\n${digest(d)}\n\nSuggest 3 new, small, specific daily habits that would help this person, based on the data. Avoid these existing ones: ${avoid.join('; ') || 'none'}.
Reply with only a JSON array like:
[{"icon":"🚶","name":"Walk after lunch","why":"One short sentence that mentions their data."}]
"name" is at most 6 words. "icon" is one emoji.`,
    temperature: 0.9,
  }),

  reflect: (entry, moodLabel) => ({
    system: `${SYSTEM}\nYou are reading the user's private journal entry, with their permission.`,
    prompt: `${entry.prompt ? `Journal prompt: ${entry.prompt}\n` : ''}${moodLabel ? `Mood that day: ${moodLabel}\n` : ''}Entry:\n"""${entry.text.slice(0, 1500)}"""\n\nWrite a short, warm reflection (2-3 sentences) that notices something meaningful in what they wrote, then ask one gentle follow-up question on its own line.`,
    temperature: 0.7,
  }),

  weekly: (d, summary) => ({
    system: SYSTEM,
    prompt: `The user's week in numbers:\n${summary}\n\nMore context:\n${digest(d)}\n\nWrite their weekly review in 3 short lines starting with "- ": one thing that went well, one pattern you notice, and one small, specific experiment for next week. Under 80 words.`,
    temperature: 0.6,
  }),
}

/** Pull a JSON array of habit ideas out of a small model's answer, tolerating extra text. */
export function parseIdeas(text) {
  const s = text.indexOf('['), e = text.lastIndexOf(']')
  let arr = []
  if (s >= 0 && e > s) { try { arr = JSON.parse(text.slice(s, e + 1)) } catch { arr = [] } }
  if (!arr.length) { // fall back to one object per line
    for (const m of text.matchAll(/\{[^{}]*\}/g)) { try { arr.push(JSON.parse(m[0])) } catch { /* skip */ } }
  }
  return arr.filter(x => x && typeof x.name === 'string' && x.name.trim())
    .map(x => ({ icon: (typeof x.icon === 'string' && x.icon.trim().slice(0, 4)) || '✨', name: x.name.trim().slice(0, 40), why: String(x.why || '').trim().slice(0, 160) }))
    .slice(0, 3)
}

/** Live status of the on-device model, polling while a download is in progress. */
export function useLocalAI() {
  const [st, setSt] = useState({ state: localAI.available ? 'checking' : 'none', supported: false })
  const refresh = useCallback(async () => setSt(await localAI.status()), [])
  useEffect(() => {
    refresh()
    let sub
    localAI.onStatus(e => { if (e.state === 'loading' || e.state === 'loaded') setSt(s => ({ ...s, loaded: e.state === 'loaded', loading: e.state === 'loading' })); else refresh() }).then(s => { sub = s })
    return () => sub?.remove()
  }, [refresh])
  useEffect(() => {
    if (!['downloading', 'verifying', 'paused'].includes(st.state)) return
    const t = setInterval(refresh, 1500)
    return () => clearInterval(t)
  }, [st.state, refresh])
  return { ...st, ready: st.state === 'ready', refresh }
}

/** Small inline "ask the coach" block: streams one answer for a fixed prompt. */
export function useCoachAnswer() {
  const d = useData()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async build => {
    if (busy) return
    setBusy(true); setText('')
    try { const p = build(d); const out = await localAI.generate({ system: p.system, prompt: p.prompt, temperature: p.temperature }, setText); setText(out.trim()) }
    catch (e) { setText(`Couldn't get an answer: ${e?.message || 'error'}`) }
    setBusy(false)
  }
  return { text, busy, run, stop: () => localAI.stop(), d }
}
