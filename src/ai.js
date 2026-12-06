/**
 * The on-device AI coach: prompt building and hooks. The model runs on the phone
 * (see native.js → localAI and LocalAIPlugin.java); nothing here talks to a server.
 */
import { useCallback, useEffect, useState } from 'react'
import { localAI } from './native.js'
import { dayKey, lastDays } from './store.js'
import { MOODS, PROGRAMS } from './content.js'
import { quadrantOf, useData } from './data.jsx'
import { habitStats, scheduleLabel, weekStartOf } from './habitStats.js'
import { analyze, fmtDur } from './phone.js'
import { moodLinks } from './suggest.js'
import { adaptSummary } from './adapt.js'

export const COACH_NAME = 'Calm'

// Small models drift into other languages (Qwen likes Chinese); pin the language explicitly.
const LANG = 'Always write in clear, simple English, even if some data below is in another language.'

export const SYSTEM = `You are ${COACH_NAME}, a warm, practical wellbeing and productivity coach inside the Calm Habits app. ${LANG}
Rules: be concise (under 120 words unless asked for more). Use the user's data below to be specific: mention real habits, numbers and patterns. Be kind, never preachy or judgmental. Suggest small, concrete next steps. Plain text only: short paragraphs or lines starting with "- ". No headings, no markdown bold. You are not a doctor or therapist: for medical issues or crisis, gently suggest professional help.`

const fmtM = m => (m >= 60 ? `${Math.floor(m / 60)}h${Math.round(m % 60) ? ` ${Math.round(m % 60)}m` : ''}` : `${Math.round(m)}m`)
const clock = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}${m < 720 ? 'am' : 'pm'}`
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
const ago = ts => { const d = Math.round((Date.now() - ts) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago` }

/** A compact, factual summary of everything in the app, fed to the model as context. */
export function digest(d, { journal = true } = {}) {
  const days = lastDays(7), prev = lastDays(14).slice(0, 7), today = dayKey()
  const L = []
  const now = new Date()
  const S = d.settings
  L.push(`Now: ${now.toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' })}, ${now.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}.${S.name ? ` Name: ${S.name}.` : ''}${S.goals?.length ? ` Their goals: ${S.goals.join(', ')}.` : ''}`)

  // meditation
  const med = days.reduce((s, k) => s + (d.minutesByDay[k] || 0), 0), medP = prev.reduce((s, k) => s + (d.minutesByDay[k] || 0), 0)
  const medDays = days.filter(k => d.minutesByDay[k] > 0).length
  const last = d.sessions[d.sessions.length - 1]
  L.push(`Meditation: ${fmtM(med)} on ${medDays}/7 days this week (last week ${fmtM(medP)}), goal ${S.goal} min/day, streak ${d.streak} days, today ${fmtM(d.todayMinutes)}.${last ? ` Last session: "${last.title}" ${last.minutes} min, ${ago(last.ts)}.` : ''}`)
  const progs = PROGRAMS.map(p => ({ p, n: Object.keys(d.programs[p.id]?.done || {}).length })).filter(x => x.n > 0 && x.n < x.p.days.length)
  if (progs.length) L.push(`Programs in progress: ${progs.map(x => `${x.p.title} (day ${x.n}/${x.p.days.length})`).join('; ')}.`)

  // focus
  const f7 = d.focus.filter(f => days.includes(f.date))
  if (f7.length || d.focus.length) {
    const labels = {}; f7.forEach(f => { labels[f.label || 'Deep work'] = (labels[f.label || 'Deep work'] || 0) + f.minutes })
    const top = Object.entries(labels).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l, m]) => `${l} ${fmtM(m)}`)
    L.push(`Focus: ${fmtM(f7.reduce((s, f) => s + f.minutes, 0))} in ${f7.length} rounds this week (${f7.filter(f => f.completed).length} finished, round length ${S.focusLen} min), today ${fmtM(d.todayFocus)}.${top.length ? ` On: ${top.join(', ')}.` : ''}`)
  }

  // habits
  if (d.habits.length) {
    const opts = { weekStart: weekStartOf(S) }
    const hs = d.habits.slice(0, 10).map(h => {
      const st = habitStats(h, k => d.habitDone(h, k), opts)
      const times = Object.values(h.at || {})
      return `${h.name} [${scheduleLabel(h)}${h.remind ? `, reminder ${h.remind}` : ''}]: ${Math.round(st.rate)}% kept (30d), streak ${st.streak} ${st.unit}${st.streak === 1 ? '' : 's'}${d.habitDone(h, today) ? ', done today' : ''}${times.length >= 3 ? `, usually done ~${clock(median(times))}` : ''}`
    })
    L.push(`Habits:\n- ${hs.join('\n- ')}`)
  } else L.push('No habits set up yet.')

  // mood
  const m14 = lastDays(14).map(k => d.moods[k]).filter(Boolean)
  if (m14.length) {
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length
    const mNow = days.map(k => d.moods[k]).filter(Boolean), mPrev = prev.map(k => d.moods[k]).filter(Boolean)
    const tags = {}; days.forEach(k => (d.moodTags[k] || []).forEach(t => { tags[t] = (tags[t] || 0) + 1 }))
    const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t)
    const links = moodLinks(d.moods, d.moodTags).map(l => `${l.tag} ${l.diff > 0 ? '+' : ''}${l.diff.toFixed(1)}`)
    L.push(`Mood (1-5): ${mNow.length ? avg(mNow).toFixed(1) : 'n/a'} this week${mPrev.length ? ` vs ${avg(mPrev).toFixed(1)} last week` : ''}${d.moods[today] ? `, today ${MOODS[d.moods[today] - 1][1]}` : ', not logged today'}${top.length ? `; often tagged ${top.join(', ')}` : ''}${links.length ? `; mood difference on tagged days: ${links.join(', ')}` : ''}.`)
  }

  // tasks
  const open = d.tasks.filter(t => !t.done)
  if (d.tasks.length) {
    const q = { do: 0, plan: 0, delegate: 0, drop: 0 }; open.forEach(t => { q[quadrantOf(t)]++ })
    const overdue = open.filter(t => t.due && t.due < today)
    const doneWeek = d.tasks.filter(t => t.doneAt && Date.now() - t.doneAt < 7 * 864e5).length
    const key = open.filter(t => quadrantOf(t) === 'do' || (t.due && t.due <= today)).slice(0, 5).map(t => `${t.title}${t.due ? ` (due ${t.due < today ? 'overdue' : t.due === today ? 'today' : t.due})` : ''}`)
    L.push(`Tasks: ${open.length} open (urgent+important ${q.do}, important ${q.plan}, urgent ${q.delegate}, neither ${q.drop}), ${overdue.length} overdue, ${doneWeek} done this week.${key.length ? ` Most pressing: ${key.join('; ')}.` : ''}`)
    const planned = open.filter(t => t.today === today || (t.due === today))
    const doneToday = d.tasks.filter(t => (t.doneAt && dayKey(new Date(t.doneAt)) === today) || (t.completions || []).some(c => dayKey(new Date(c)) === today))
    if (planned.length || doneToday.length) L.push(`Today's plan: ${planned.length ? planned.slice(0, 6).map(t => `${t.title}${t.time ? ` at ${t.time}` : ''}${t.subtasks?.length ? ` (${t.subtasks.filter(x => x.done).length}/${t.subtasks.length} steps)` : ''}`).join('; ') : 'nothing left planned'}.${doneToday.length ? ` Done today: ${doneToday.slice(0, 5).map(t => t.title).join('; ')}.` : ''}`)
    const rec = open.filter(t => t.repeat).slice(0, 4)
    if (rec.length) L.push(`Recurring tasks: ${rec.map(t => `${t.title} (every ${t.repeat.every})`).join('; ')}.`)
  }

  // phone
  const A = analyze({ phoneDays: d.phone.days, apps: d.phone.apps, overrides: d.phone.overrides, n: 7, sessionMinutes: d.minutesByDay, moods: d.moods, screenGoalMin: S.screenGoal })
  if (A?.haveData) {
    const apps = (A.apps || []).slice(0, 3).map(a => `${a.label} ${fmtDur(a.msPerDay)}`)
    L.push(`Phone: ${fmtDur(A.avgDaily)}/day screen time${A.prevAvgDaily ? ` (last week ${fmtDur(A.prevAvgDaily)})` : ''}${S.screenGoal ? `, limit ${fmtM(S.screenGoal)}` : ''}; top apps ${apps.join(', ')}; ${Math.round(A.unlocksAvg || 0)} pickups/day; ${fmtDur(A.nightAvgMs || 0)} use after midnight.${d.blocker?.enabled ? ` App blocker on for ${d.blocker.apps.length} apps.` : ''}`)
  }

  // journal (private; it's all on the phone)
  if (journal && d.journal.length) {
    const js = [...d.journal].sort((a, b) => b.ts - a.ts).slice(0, 3).map(j => `${ago(j.ts)}${j.mood ? ` (mood ${MOODS[j.mood - 1][1]})` : ''}: "${j.text.replace(/\s+/g, ' ').slice(0, 220)}"`)
    L.push(`Recent journal entries:\n- ${js.join('\n- ')}`)
  }

  const badges = Object.keys(d.badges || {}).length
  if (badges) L.push(`Achievements unlocked: ${badges}.`)
  const tune = adaptSummary(d)
  if (tune) L.push(tune)
  return L.join('\n')
}

const NON_LATIN = /[Ѐ-ӿ֐-ۿ぀-ヿ㐀-鿿가-힯豈-﫿]/
/** true if the text is in a script other than Latin (the app is in English) */
export const wrongScript = t => NON_LATIN.test(t)

export const prompts = {
  chat: d => `${SYSTEM}\n\nWhat you know about the user (from the app, on their phone):\n${digest(d)}`,

  habitIdeas: (d, avoid) => ({
    system: `You suggest habits. Reply with JSON only, no other text. Write every value in English.`,
    prompt: `About the user:\n${digest(d, { journal: false })}\n\nSuggest 3 new, small, specific habits that would help this person, based on the data. Avoid these existing ones: ${avoid.join('; ') || 'none'}.
Reply with only a JSON array, in English, like:
[{"icon":"🚶","name":"Walk after lunch","why":"One short sentence that mentions their data."}]
"name" is at most 6 English words. "icon" is one emoji.`,
    temperature: 0.7,
  }),

  reflect: (entry, moodLabel) => ({
    system: `${SYSTEM}\nYou are reading the user's private journal entry, with their permission. Reply in English unless the entry is written in another language, then reply in that language.`,
    prompt: `${entry.prompt ? `Journal prompt: ${entry.prompt}\n` : ''}${moodLabel ? `Mood that day: ${moodLabel}\n` : ''}Entry:\n"""${entry.text.slice(0, 1500)}"""\n\nWrite a short, warm reflection (2-3 sentences) that notices something meaningful in what they wrote, then ask one gentle follow-up question on its own line.`,
    temperature: 0.7,
  }),

  weekly: (d, summary) => ({
    system: SYSTEM,
    prompt: `The user's week in numbers:\n${summary}\n\nEverything else from the app:\n${digest(d)}\n\nWrite their weekly review in 3 short lines starting with "- ": one thing that went well, one pattern you notice (connect two kinds of data if you can, e.g. sleep and mood, phone use and focus), and one small, specific experiment for next week. Under 90 words.`,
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
  return arr.filter(x => x && typeof x.name === 'string' && x.name.trim() && !wrongScript(x.name) && !wrongScript(String(x.why || '')))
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
