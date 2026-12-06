import { dayKey, parseKey, addDays } from './store.js'

export const CATS = {
  Social: '#ff8fb1', Messaging: '#8ab4ff', Video: '#ff9a76', Games: '#c4a6ff', Music: '#7ee0c3',
  Productivity: '#ffd166', Reading: '#9be15d', Browsing: '#6ec6ff', Shopping: '#f4a8ff',
  Wellbeing: '#5eead4', Utilities: '#9aa3cc', Other: '#7c86b2',
}
export const CAT_NAMES = Object.keys(CATS)
const ATTENTION = new Set(['Social', 'Video', 'Games', 'Shopping'])
export const isAttention = c => ATTENTION.has(c)

// Android ApplicationInfo.CATEGORY_* -> our categories
const NATIVE = { 0: 'Games', 1: 'Music', 2: 'Video', 4: 'Social', 5: 'Reading', 7: 'Productivity' }

const RULES = [
  ['Wellbeing', /headspace|calm|fitbit|strava|myfitnesspal|apps\.fitness|shealth|samsung\.android\.shealth|insighttimer|balance|com\.jmrotter\.calmhabits/],
  ['Social', /instagram|facebook\.(katana|lite)|twitter|com\.x\.|snapchat|pinterest|reddit|tumblr|linkedin|bluesky|mastodon|musically|ugc\.trill|tiktok|bereal|weibo|threads/],
  ['Messaging', /whatsapp|telegram|jp\.naver\.line|discord|org\.thoughtcrime|facebook\.orca|apps\.messaging|android\.mms|kakao|tencent\.mm|viber|skype|signal/],
  ['Video', /google\.android\.youtube$|netflix|hulu|disney|avod|primevideo|twitch|nicovideo|abema|tver|vlc|dazn|crunchyroll|plex/],
  ['Music', /spotify|youtube\.music|apple\.android\.music|soundcloud|audible|podcast|pandora|amazon\.mp3|radiko/],
  ['Games', /supercell|king\.|mojang|roblox|pokemon|nianticlabs|mihoyo|nintendo|epicgames|unity|\.game|games\./],
  ['Productivity', /apps\.gm$|android\.gm|calendar|apps\.docs|apps\.drive|apps\.sheets|apps\.keep|notion|evernote|todoist|microsoft\.(office|teams|outlook)|outlook|onenote|slack|zoom|trello|asana|obsidian|github|termux|dropbox|apps\.tasks/],
  ['Reading', /news|medium|kindle|pocket|feedly|nhk|nikkei|smartnews|apps\.books|reader/],
  ['Browsing', /chrome|firefox|brave|opera|emmx|sbrowser|duckduckgo|vivaldi/],
  ['Shopping', /mshop|rakuten|mercari|shopee|aliexpress|ebay|zozo|amazon\.avod/],
  ['Utilities', /settings|camera|gallery|apps\.photos|apps\.maps|clock|calculator|documentsui|files|dialer|contacts|wallet|launcher|packageinstaller|keyboard|inputmethod|gboard|vending|deskclock/],
]

export function categorize(pkg, meta, overrides = {}) {
  if (overrides[pkg]) return overrides[pkg]
  if (meta?.self) return 'Wellbeing'
  for (const [cat, re] of RULES) if (re.test(pkg)) return cat
  if (meta && NATIVE[meta.cat] !== undefined) return NATIVE[meta.cat]
  if (meta?.system) return 'Utilities'
  return 'Other'
}

export const fmtDur = ms => {
  const m = Math.round(ms / 60000)
  if (ms > 0 && m < 1) return '<1m'
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}
export const fmtClock = minutes => {
  const h = Math.floor(minutes / 60) % 24, m = Math.round(minutes % 60)
  const ap = h >= 12 ? 'pm' : 'am'
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ap}`
}
export const fmtHour = h => `${h % 12 || 12}${h >= 12 ? 'pm' : 'am'}`

// ---- per-app timing and overnight gaps (newer Android builds; older stored days lack these fields) ----
/** true when a stored day came from a build that reports app timing and screen-off gaps */
export const hasTiming = day => Array.isArray(day?.screenOff)
/** ms epoch of the first time `pkg` was in the foreground that day, or null (not used, or unknown on older data) */
export const firstUseOf = (day, pkg) => { const t = day?.apps?.[pkg]?.firstUse; return typeof t === 'number' && t > 0 ? t : null }
/** 24 hourly ms buckets for `pkg` (only sent for apps used over 1 min that day), or null */
export const appHourly = (day, pkg) => { const h = day?.apps?.[pkg]?.hourly; return Array.isArray(h) && h.length === 24 ? h.slice() : null }
/**
 * The longest screen-off gap of the night from `prevDay` 18:00 to `day` 12:00 (local time), as
 * { start, end, ms }, or null. Gaps come from both days (each is stored in the day it started) and are
 * returned whole, not clipped to the window. `bridge` (ms) joins gaps split by a brief screen-on.
 */
export function longestNightGap(prevDay, day, { bridge = 0 } = {}) {
  const ref = day?.date ? parseKey(day.date) : prevDay?.date ? addDays(parseKey(prevDay.date), 1) : null
  if (!ref) return null
  const from = addDays(ref, -1).setHours(18, 0, 0, 0), to = new Date(ref).setHours(12, 0, 0, 0)
  const seen = new Set(), gaps = []
  for (const g of [...(prevDay?.screenOff || []), ...(day?.screenOff || [])]) {
    if (!Array.isArray(g) || g.length < 2 || typeof g[0] !== 'number' || !(g[1] > g[0]) || seen.has(g[0])) continue
    seen.add(g[0]); gaps.push([g[0], g[1]])
  }
  gaps.sort((x, y) => x[0] - y[0])
  const joined = []
  for (const g of gaps) {
    const last = joined[joined.length - 1]
    if (last && g[0] - last[1] <= bridge) last[1] = Math.max(last[1], g[1])
    else joined.push(g)
  }
  let best = null
  for (const [start, end] of joined) if (start < to && end > from && (!best || end - start > best.ms)) best = { start, end, ms: end - start }
  return best
}

const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0)
const avg = (a, f) => (a.length ? sum(a, f) / a.length : 0)

function aggregate(days, apps, overrides) {
  const byApp = {}, byCat = {}, hourly = Array(24).fill(0)
  for (const d of days) {
    for (const [pkg, v] of Object.entries(d.apps || {})) {
      const a = (byApp[pkg] ??= { pkg, ms: 0, launches: 0 })
      a.ms += v.ms; a.launches += v.launches
      const cat = categorize(pkg, apps[pkg], overrides)
      byCat[cat] = (byCat[cat] || 0) + v.ms
    }
    d.hourly?.forEach((v, h) => { hourly[h] += v })
  }
  return { byApp, byCat, hourly, total: sum(days, d => d.totalMs) }
}

/** Analyse the last `n` days (only days the OS reported). */
export function analyze({ phoneDays, apps, overrides = {}, n = 7, sessionMinutes = {}, moods = {}, screenGoalMin = 0 }) {
  const today = new Date()
  const keys = Array.from({ length: n }, (_, i) => dayKey(addDays(today, i - (n - 1))))
  const prevKeys = Array.from({ length: n }, (_, i) => dayKey(addDays(today, i - (2 * n - 1))))
  const get = ks => ks.map(k => phoneDays[k]).filter(d => d && d.available)
  const days = get(keys), prevDays = get(prevKeys)
  const full = days.filter(d => !d.partial)           // today is incomplete; exclude from averages when possible
  const base = full.length ? full : days
  const out = { keys, series: keys.map(k => phoneDays[k] || null), haveData: days.length > 0, daysCount: days.length, insights: [] }
  if (!days.length) return out

  const agg = aggregate(base, apps, overrides)
  const prevAgg = aggregate(prevDays.filter(d => !d.partial), apps, overrides)
  const nb = base.length
  out.baseDays = nb
  out.avgDaily = agg.total / nb
  out.prevAvgDaily = prevDays.length ? prevAgg.total / prevDays.filter(d => !d.partial).length : null
  out.today = phoneDays[dayKey(today)] || null
  out.unlocksAvg = avg(base, d => d.unlocks || d.screenOns)
  out.sessionsAvg = avg(base, d => d.sessions)
  out.microAvg = avg(base, d => d.micro)
  out.microShare = sum(base, d => d.sessions) ? sum(base, d => d.micro) / sum(base, d => d.sessions) : 0
  out.avgSessionMs = sum(base, d => d.sessions) ? agg.total / sum(base, d => d.sessions) : 0
  out.longestMs = Math.max(0, ...base.map(d => d.longestMs))
  out.nightAvgMs = avg(base, d => d.nightMs)
  const firsts = base.filter(d => d.firstOn > 0).map(d => { const t = new Date(d.firstOn); return t.getHours() * 60 + t.getMinutes() })
  const lasts = base.filter(d => d.lastOff > 0).map(d => { const t = new Date(d.lastOff); const m = t.getHours() * 60 + t.getMinutes(); return m < 240 ? m + 1440 : m }) // after midnight counts as the same night
  out.firstOnAvg = firsts.length ? avg(firsts, x => x) : null
  out.lastOffAvg = lasts.length ? avg(lasts, x => x) % 1440 : null
  out.hourly = agg.hourly.map(v => v / nb / 60000) // minutes per hour, averaged per day
  out.peakHour = out.hourly.indexOf(Math.max(...out.hourly))

  out.categories = Object.entries(agg.byCat).map(([cat, ms]) => ({ cat, ms, share: ms / agg.total, color: CATS[cat] })).sort((a, b) => b.ms - a.ms)
  out.attentionShare = sum(out.categories.filter(c => isAttention(c.cat)), c => c.share)
  out.apps = Object.values(agg.byApp).map(a => {
    const meta = apps[a.pkg] || {}
    const prev = prevAgg.byApp[a.pkg]?.ms
    return {
      pkg: a.pkg, label: meta.label || a.pkg, icon: meta.icon, cat: categorize(a.pkg, meta, overrides),
      msPerDay: a.ms / nb, share: a.ms / agg.total, launchesPerDay: a.launches / nb,
      msPerLaunch: a.launches ? a.ms / a.launches : 0,
      delta: prev && prevDays.length ? (a.ms / nb - prev / prevDays.filter(d => !d.partial).length) / (prev / prevDays.filter(d => !d.partial).length) : null,
    }
  }).sort((a, b) => b.msPerDay - a.msPerDay)

  // weekday vs weekend
  const wk = base.filter(d => ![0, 6].includes(parseKey(d.date).getDay())), we = base.filter(d => [0, 6].includes(parseKey(d.date).getDay()))
  if (wk.length >= 2 && we.length >= 1) { out.weekday = avg(wk, d => d.totalMs); out.weekend = avg(we, d => d.totalMs) }

  // link with meditation & mood (needs enough history)
  const med = base.filter(d => (sessionMinutes[d.date] || 0) > 0), noMed = base.filter(d => !(sessionMinutes[d.date] > 0))
  if (med.length >= 2 && noMed.length >= 2) out.medLink = { med: avg(med, d => d.totalMs), noMed: avg(noMed, d => d.totalMs), nMed: med.length, nNo: noMed.length }
  const moodPairs = base.filter(d => moods[d.date]).map(d => [d.totalMs, moods[d.date]])
  if (moodPairs.length >= 5) {
    const heavy = moodPairs.filter(([t]) => t >= out.avgDaily), light = moodPairs.filter(([t]) => t < out.avgDaily)
    if (heavy.length >= 2 && light.length >= 2) out.moodLink = { heavy: avg(heavy, x => x[1]), light: avg(light, x => x[1]) }
  }
  if (screenGoalMin > 0) out.overGoalDays = base.filter(d => d.totalMs > screenGoalMin * 60000).length

  // ---- plain-language insights ----
  const I = out.insights
  const perDay = fmtDur(out.avgDaily)
  if (out.prevAvgDaily) {
    const ch = (out.avgDaily - out.prevAvgDaily) / out.prevAvgDaily
    if (Math.abs(ch) >= 0.05) I.push({ emoji: ch < 0 ? '📉' : '📈', tone: ch < 0 ? 'good' : 'warn', text: `You averaged ${perDay} a day, ${Math.abs(Math.round(ch * 100))}% ${ch < 0 ? 'less' : 'more'} than the previous ${n} days.` })
    else I.push({ emoji: '⚖️', tone: 'neutral', text: `You averaged ${perDay} a day, about the same as the previous ${n} days.` })
  } else I.push({ emoji: '📱', tone: 'neutral', text: `You averaged ${perDay} of screen time a day over the last ${nb} day${nb > 1 ? 's' : ''}.` })
  if (out.categories[0]) I.push({ emoji: '🧭', tone: 'neutral', text: `${out.categories[0].cat} is your biggest category at ${Math.round(out.categories[0].share * 100)}% of your time.` })
  if (out.attentionShare > 0.01) I.push({ emoji: out.attentionShare > 0.5 ? '🌀' : '🎯', tone: out.attentionShare > 0.5 ? 'warn' : 'neutral', text: `Social, video, games and shopping make up ${Math.round(out.attentionShare * 100)}% of your phone time.` })
  const top = out.apps[0]
  if (top) I.push({ emoji: '🥇', tone: 'neutral', text: `${top.label} is your most-used app: ${fmtDur(top.msPerDay)} a day over ${Math.round(top.launchesPerDay)} opens.` })
  if (out.unlocksAvg >= 1) I.push({ emoji: '🔓', tone: out.unlocksAvg > 80 ? 'warn' : 'neutral', text: `You pick up your phone about ${Math.round(out.unlocksAvg)} times a day${out.microShare > 0.25 ? `, and ${Math.round(out.microShare * 100)}% of screen-ons last under 30 seconds. That suggests habitual checking.` : '.'}` })
  if (out.hourly[out.peakHour] > 0) I.push({ emoji: '🕒', tone: 'neutral', text: `Your busiest hour is ${fmtHour(out.peakHour)}, averaging ${Math.round(out.hourly[out.peakHour])} min.` })
  if (out.nightAvgMs > 10 * 60000) I.push({ emoji: '🌙', tone: 'warn', text: `Late-night use (midnight–5 am) averages ${fmtDur(out.nightAvgMs)}. Screens near bedtime can delay sleep.` })
  if (out.weekday != null && Math.abs(out.weekend - out.weekday) > 15 * 60000) I.push({ emoji: '🗓️', tone: 'neutral', text: `Weekends average ${fmtDur(out.weekend)} vs ${fmtDur(out.weekday)} on weekdays.` })
  const rising = out.apps.filter(a => a.delta != null && a.delta > 0.3 && a.msPerDay > 10 * 60000).sort((a, b) => b.delta - a.delta)[0]
  if (rising) I.push({ emoji: '⬆️', tone: 'warn', text: `${rising.label} is up ${Math.round(rising.delta * 100)}% vs the previous period.` })
  const falling = out.apps.filter(a => a.delta != null && a.delta < -0.3).sort((a, b) => b.msPerDay - a.msPerDay)[0]
  if (falling) I.push({ emoji: '⬇️', tone: 'good', text: `You cut ${falling.label} by ${Math.round(-falling.delta * 100)}%. Nice.` })
  if (out.medLink && out.medLink.noMed > out.medLink.med * 1.1) I.push({ emoji: '🧘', tone: 'good', text: `On days you meditated, you spent ${fmtDur(out.medLink.noMed - out.medLink.med)} less on your phone (${fmtDur(out.medLink.med)} vs ${fmtDur(out.medLink.noMed)}).` })
  if (out.moodLink && out.moodLink.light - out.moodLink.heavy > 0.3) I.push({ emoji: '🙂', tone: 'neutral', text: `Your mood averages ${out.moodLink.light.toFixed(1)}/5 on lighter phone days vs ${out.moodLink.heavy.toFixed(1)} on heavier ones. Correlation, not proof.` })
  if (out.overGoalDays != null) I.push({ emoji: out.overGoalDays === 0 ? '✅' : '⏱️', tone: out.overGoalDays === 0 ? 'good' : 'neutral', text: out.overGoalDays === 0 ? `You stayed under your ${fmtDur(screenGoalMin * 60000)} goal every day.` : `You went over your ${fmtDur(screenGoalMin * 60000)} goal on ${out.overGoalDays} of ${nb} days.` })
  return out
}
