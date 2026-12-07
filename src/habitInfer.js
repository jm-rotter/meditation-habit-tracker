// The app notices: link habits to what the phone already knows, and spot new ones. Pure, on-device.
import { AUTO_TYPES } from './habitAuto.js'
import { APP_CATS, catOf } from './habitAutoApps.js'
import { fmtSteps, stepHistory } from './steps.js'

const M = 60000
const pad = n => String(n).padStart(2, '0')
const hm = (h, m = 0) => `${pad(h)}:${pad(m)}`
const keyBack = (today, i) => { const [y, mo, d] = today.split('-').map(Number), x = new Date(y, mo - 1, d - i); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }
const TIME = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/

/** What could track a habit, from its name: { kind, ... } or null */
export function ruleFor(name) {
  const s = String(name || '').toLowerCase()
  if (!s.trim()) return null
  if (/\b(no|without)\s+(phone|screens?)\b|\b(phone|screen)[- ]free\b|\bunplug|\bphone down\b|\bbed by\b/.test(s)) {
    if (/\bin bed\b/.test(s)) return { kind: 'night' }
    const m = /\b(?:after|by|from)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/.exec(s)
    if (!m) return /\bin bed\b|\bnight\b/.test(s) ? { kind: 'night' } : { kind: 'off', time: '21:00' }
    let h = +m[1]
    if (h === 12 || h === 0) return { kind: 'night' }
    if (h < 12 && m[3] !== 'am') h += 12
    return h < 24 ? { kind: 'off', time: hm(h, +(m[2] || 0)) } : null
  }
  if (/\b(less|limit|reduce|cut|fewer|quit|no|stop)\b/.test(s)) {
    const app = /\b(instagram|tiktok|youtube|twitter|reddit|facebook|snapchat|threads)\b/.exec(s)
    if (app) return { kind: 'limit', app: app[1] }
    if (/\bsocial\b/.test(s)) return { kind: 'limit', app: null }
    if (/\b(phone|screen)\b/.test(s)) return { kind: 'screen' }
  }
  if (/\bsle(ep|pt)\b/.test(s) && !/\b(read|reading|run|running|walk|walking|workout|gym|meditat\w*)\b/.test(s)) { const m = /(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)\b/.exec(s); return { kind: 'sleep', hours: m ? +m[1] : null } }
  if (/\b(wake|up by|up at|get up|rise)\b/.test(s)) {
    const m = TIME.exec(s.replace(/^\D*/, '')), h = m ? +m[1] : 7
    return { kind: 'wake', time: h >= 1 && h <= 12 ? hm(h === 12 ? 12 : h % 12, +(m?.[2] || 0)) : '07:00' }
  }
  if (/meditat|mindful/.test(s)) return { kind: 'meditate' }
  if (/\b(spanish|french|german|italian|japanese|korean|chinese|mandarin|portuguese|russian|arabic|hindi|language|duolingo|vocab)/.test(s)) return { kind: 'app', cat: 'language' }
  if (/\b(read|reading|books?|kindle)\b/.test(s)) return { kind: 'app', cat: 'reading' }
  if (/\b(run|running|jog|jogging|walk|walking|workout|work out|gym|exercise|cardio|cycling|bike|swim|steps|lift|lifting)\b/.test(s)) return { kind: 'app', cat: 'fitness' }
  return null
}

const labelOf = (apps, pkg) => apps?.[pkg]?.label || String(pkg).split('.').pop()
const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + pad(m) : ''}${h >= 12 ? 'pm' : 'am'}` }

/** Short text for what an auto habit watches ("Kindle 10m", "Sleep 8h", "Up by 7:00") */
export function autoLabel(h, apps) {
  switch (h?.auto) {
    case 'app': return `${labelOf(apps, h.autoApp)} ${h.autoMin}m`
    case 'limit': return `${labelOf(apps, h.autoApp)} < ${h.autoMin}m`
    case 'sleep': return `Sleep ${h.autoHours}h`
    case 'wake': return `Up by ${String(h.autoTime).replace(/^0/, '')}`
    case 'off': return `Phone down ${clock(h.autoTime)}`
    case 'steps': return `${fmtSteps(h.autoSteps || 6000)} steps`
    default: return AUTO_TYPES[h?.auto]?.label || ''
  }
}

const TEXT = {
  app: (p, apps) => `It ticks itself after ${p.autoMin} min in ${labelOf(apps, p.autoApp)}.`,
  limit: (p, apps) => `It ticks itself on days you use ${labelOf(apps, p.autoApp)} under ${p.autoMin} min.`,
  meditate: () => 'It ticks itself when you meditate in the app.',
  sleep: p => `It ticks itself after ${p.autoHours} hours of sleep.`,
  wake: p => `It ticks itself when you first pick up your phone before ${p.autoTime.replace(/^0/, '')}.`,
  off: p => `It ticks itself when your phone stays down after ${clock(p.autoTime)}.`,
  night: () => 'It ticks itself when your phone stays down from midnight to 5 am.',
  steps: p => `It ticks itself on days you walk ${fmtSteps(p.autoSteps)} steps.`,
  screen: (p, apps, goal) => `It ticks itself on days you stay under ${Math.floor(goal / 60)}h ${pad(goal % 60)}m on your phone.`,
}

/**
 * Suggestions to track habits automatically, most useful first. Links for existing habits come before new ones.
 * Only apps seen in the last 14 days of usage are offered; without usage access (access: false) or usage data only
 * step ideas are. -> [{ key, title, text, habitId?, patch? (for updateHabit), add? (for addHabit), setGoal? (screen minutes) }]
 */
export function inferSuggestions({ habits = [], phone, hidden = {}, today, settings = {}, access = true }) {
  const days = Array.from({ length: 14 }, (_, i) => phone?.days?.[keyBack(today, i)])
  const usage = access && days.some(d => d?.available)
  const apps = phone?.apps || {}
  // feature: q-steps-auto: the last 7 whole days of steps; a walking habit links once 3 have data, a new one is offered after 5 days of 5,000+
  const steps = walkWeek(stepHistory(phone), today)
  let walkFree = !habits.some(h => h.auto === 'steps')
  const msOn = (d, pkg) => d?.apps?.[pkg]?.ms || 0
  const total = pkg => days.reduce((t, d) => t + msOn(d, pkg), 0)
  const watched = new Set(habits.filter(h => h.autoApp).map(h => h.autoApp))
  const seen = [...new Set(days.flatMap(d => Object.keys(d?.apps || {})))].filter(p => total(p) > 0 && !apps[p]?.self && !watched.has(p))
  const top = cat => seen.filter(p => catOf(p, apps[p]?.label) === cat).sort((a, b) => total(b) - total(a))[0]
  const out = [], used = new Set()

  for (const h of habits) {
    if (h.auto) continue
    if (walkFree && steps.known >= 3 && WALK.test(h.name.toLowerCase()) && !DOG.test(h.name.toLowerCase())) {
      walkFree = false
      const patch = { auto: 'steps', autoSteps: stepsIn(h.name) || steps.target || 6000 }, key = `infer:${h.id}:steps:`
      if (!hidden[key]) out.push({ key, habitId: h.id, title: `Track “${h.name}” automatically?`, text: TEXT.steps(patch), patch })
      continue
    }
    if (!usage) continue
    const r = ruleFor(h.name)
    let patch = null, setGoal
    if (r?.kind === 'app') { const p = top(r.cat); if (p) patch = { auto: 'app', autoApp: p, autoMin: APP_CATS[r.cat].min } }
    else if (r?.kind === 'limit') {
      const p = r.app ? seen.find(x => (apps[x]?.label || x).toLowerCase().includes(r.app) || x.includes(r.app)) : top('social')
      if (p) patch = { auto: 'limit', autoApp: p, autoMin: 30 }
    } else if (r?.kind === 'screen') {
      patch = { auto: 'screen' }
      if (!(settings.screenGoal > 0)) {
        const av = days.slice(0, 7).filter(d => d?.available && d.totalMs > 0)
        if (!av.length) patch = null
        else setGoal = Math.max(15, Math.round((av.reduce((t, d) => t + d.totalMs, 0) / av.length / M) * 0.8 / 15) * 15)
      }
    }
    else if (r?.kind === 'meditate') patch = { auto: 'meditate' }
    else if (r?.kind === 'sleep') patch = { auto: 'sleep', autoHours: r.hours || settings.sleepTarget || 8 }
    else if (r?.kind === 'wake') patch = { auto: 'wake', autoTime: r.time }
    else if (r?.kind === 'off') patch = { auto: 'off', autoTime: r.time }
    else if (r?.kind === 'night') patch = { auto: 'night' }
    if (!patch || (patch.autoApp && used.has(patch.autoApp))) continue
    const key = `infer:${h.id}:${patch.auto}:${patch.autoApp || ''}`
    if (patch.autoApp) used.add(patch.autoApp)
    if (hidden[key]) continue
    const goal = setGoal || settings.screenGoal
    out.push({ key, habitId: h.id, title: `Track “${h.name}” automatically?`, text: TEXT[patch.auto](patch, apps, goal), patch, ...(setGoal ? { setGoal } : {}) })
  }

  const spots = []
  if (walkFree && steps.target && !hidden['infer:new:steps']) {
    const add = { name: 'Walk', icon: '🚶', color: APP_CATS.fitness.color, auto: 'steps', autoSteps: steps.target, created: steps.from }
    spots.push({ n: steps.walked, s: { key: 'infer:new:steps', title: `You walk about ${fmtSteps(steps.usual)} steps most days. Track it?`, text: TEXT.steps(add), add } })
  }
  for (const p of usage ? seen : []) {
    const cat = catOf(p, apps[p]?.label)
    if (!cat || cat === 'social' || used.has(p) || hidden[`infer:new:${p}`]) continue
    const n = days.slice(0, 7).filter(d => msOn(d, p) >= 10 * M).length
    if (n < 5) continue
    const c = APP_CATS[cat], label = labelOf(apps, p)
    const first = days.findLastIndex(d => msOn(d, p) > 0) // history starts at first use, so filled-in days count
    const add = { name: label, icon: c.icon, color: c.color, auto: 'app', autoApp: p, autoMin: c.min, created: keyBack(today, first) }
    spots.push({ n, s: { key: `infer:new:${p}`, title: `You used ${label} ${n} of 7 days. Track it?`, text: TEXT.app(add, apps), add } })
  }
  return [...out, ...spots.sort((a, b) => b.n - a.n).map(x => x.s)]
}

const WALK = /\b(walk|walks|walking|steps?)\b/, DOG = /\bdogs?\b/ // walking the dog is about the dog, not a step count
/** a steps target written in a habit name ("10k steps", "8,000 steps"), rounded to 1,000 */
const stepsIn = name => {
  const m = /(\d+(?:[.,]\d+)?)\s*(k)?\s*steps?\b/i.exec(name || '')
  if (!m) return null
  const n = m[2] ? parseFloat(m[1].replace(',', '.')) * 1000 : +m[1].replace(/[.,]/g, '')
  return n >= 500 ? Math.min(20000, Math.max(1000, Math.round(n / 1000) * 1000)) : null
}
/** the last 7 whole days of steps: { known (days with data), walked (days of 5,000+), usual (median, nearest 1,000), target, from } */
function walkWeek(sd, today) {
  const keys = Array.from({ length: 7 }, (_, i) => keyBack(today, i + 1)).filter(k => sd[k] != null)
  const vals = keys.map(k => sd[k]).sort((a, b) => a - b), walk = vals.filter(v => v >= 5000).sort((a, b) => b - a)
  // the target was met on 5 of the 7 days, so it starts out reachable
  const target = walk.length >= 5 ? Math.min(20000, Math.floor(walk[4] / 1000) * 1000) : null
  return { known: vals.length, walked: walk.length, usual: Math.round(vals[vals.length >> 1] / 1000) * 1000, target, from: keys[keys.length - 1] }
}
