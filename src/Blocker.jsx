import { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { blocker as nb, isNative, phone as nativePhone } from './native.js'
import { dayKey } from './store.js'
import { Chips, Sheet, Toggle } from './ui.jsx'
import { useUX, haptic } from './ux.jsx'
import { enforceable, goalPkgs, blockLine, goalBlocks, windowActive } from './goalBlocks.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

const SUGGEST = /instagram|tiktok|musically|ugc\.trill|twitter|com\.x\.|facebook\.katana|reddit|youtube$|snapchat|netflix|twitch|pinterest|threads/

function Perm({ ok, title, text, action, onAction }) {
  return (
    <div className={`perm ${ok ? 'ok' : ''}`}>
      <span className="perm-dot">{ok ? <Icon name="check" size={14} stroke={3} /> : '!'}</span>
      <div className="grow"><b>{title}</b><div className="muted small">{text}</div></div>
      {!ok && <button className="ghost small-btn" onClick={onAction}>{action}</button>}
    </div>
  )
}

const WHEN = [['always', 'Always pause'], ['new', 'When something’s new'], ['batch', 'At set times']]
const fmtClock = hhmm => { const [h, m] = hhmm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) }

/** feature: q-friction. When a chosen app gets the pause: always, only with nothing new waiting, or outside check times */
function AppWhen({ c, set }) {
  const when = c.when || 'always', checks = c.checks || []
  const [add, setAdd] = useState('')
  return (
    <>
      <div className="limit-row"><span className="muted small">{tr("Pause")}</span>
        {WHEN.map(([k, l]) => <button type="button" key={k} className={`mini-chip ${when === k ? 'on' : ''}`} aria-pressed={when === k}
          onClick={() => set(k === 'batch' && !checks.length ? { when: k, checks: ['09:00', '13:00', '18:00'], checkMin: c.checkMin || 20 } : { when: k })}>{tr(l)}</button>)}
      </div>
      {when === 'new' && <div className="muted small">{tr("Opens freely when a message or call is waiting. Otherwise: “Nothing new”.")}</div>}
      {when === 'batch' && <>
        <div className="limit-row"><span className="muted small">{tr("Opens at")}</span>
          {checks.map(t => <button type="button" key={t} className="mini-chip on" aria-label={tr("Remove {v1}", { v1: fmtClock(t) })} onClick={() => set({ checks: checks.filter(x => x !== t) })}>{fmtClock(t)} ×</button>)}
          <input type="time" className="mini-time" value={add} aria-label={tr("Add a check time")} onChange={e => setAdd(e.target.value)} />
          {add && <button type="button" className="mini-chip" onClick={() => { set({ checks: [...new Set([...checks, add])].sort() }); setAdd('') }}>{tr("Add")}</button>}
        </div>
        <div className="limit-row"><span className="muted small">{tr("For")}</span>
          {[10, 20, 30].map(m => <button type="button" key={m} className={`mini-chip ${(c.checkMin || 20) === m ? 'on' : ''}`} onClick={() => set({ checkMin: m })}>{tr("{m} min", { m })}</button>)}
        </div>
      </>}
    </>
  )
}

/** feature: q-goal-blocks. The Enforce switch under an app goal: the blocker holds its time window or daily limit */
export function EnforceGoal({ g }) {
  const { updateGoal, blocker, updateBlocker, phone } = useData()
  const { toast } = useUX()
  const [setup, setSetup] = useState(false)
  if (!isNative || g.paused || !enforceable(g.rule)) return null
  const on = !!g.enforce, line = blockLine(g.rule)
  const sub = !on ? 'Let the blocker hold this goal'
    : !blocker.enabled ? 'The blocker is off, so this isn’t enforced'
      : !goalPkgs(g.rule, phone).length ? `${g.rule.apps.join(', ')} isn’t in your usage data yet` : line
  const change = async v => {
    const was = !!g.enforce
    updateGoal(g.id, { enforce: v }); haptic()
    const undo = { label: 'Undo', onClick: () => updateGoal(g.id, { enforce: was }) }
    if (!v) return toast(tr("No longer enforced"), { icon: '🔓', action: undo })
    if (blocker.enabled) return toast(line, { icon: '🛡️', action: undo })
    const s = await nb.status().catch(() => ({}))
    if (s.overlay && s.usage) {
      updateBlocker({ enabled: true })
      toast(tr("Blocker on. It holds this goal now"), { icon: '🛡️', action: { label: 'Undo', onClick: () => { updateGoal(g.id, { enforce: was }); updateBlocker({ enabled: false }) } } })
    } else { toast(tr("Allow both permissions, then turn the blocker on"), { icon: '🔐' }); setSetup(true) }
  }
  return (
    <div className="goal-enforce">
      <div className="grow"><b className="small">{tr("Enforce")}</b><span className="muted small block">{sub}</span></div>
      <Toggle on={on} onChange={change} label={tr("Enforce goal: {v1}", { v1: g.rule.text || line })} />
      {setup && <BlockerSetup onClose={() => setSetup(false)} />}
    </div>
  )
}

/** enforced goals in the blocker sheet: what each holds, whether it's holding now, and today's escapes */
function GoalHolds({ goals, phone, today }) {
  const held = goals.filter(g => g.enforce && !g.paused && enforceable(g.rule))
  if (!held.length) return null
  const now = new Date()
  return (
    <>
      <h3 className="label">{tr("Goals it enforces")}</h3>
      <div className="goal-holds">
        {held.map(g => {
          const b = goalBlocks([g], phone), pkgs = goalPkgs(g.rule, phone)
          const holding = b.windows.some(w => windowActive(w, now))
          const once = pkgs.reduce((n, p) => n + (today[p]?.once || 0), 0)
          const note = !pkgs.length ? 'Not on this phone yet' : [holding && 'Holding now', once > 0 && `just this once ×${once} today`].filter(Boolean).join(' · ')
          return <div key={g.id} className="pick-row"><div className="grow"><b>{blockLine(g.rule)}</b>{note && <div className="muted small">{note}</div>}</div></div>
        })}
      </div>
    </>
  )
}

export default function BlockerSetup({ onClose }) {
  const { blocker, updateBlocker, phone, goals } = useData()
  const { toast } = useUX()
  const [status, setStatus] = useState({ overlay: false, usage: false, running: false, notif: false })
  const [apps, setApps] = useState(null)
  const [q, setQ] = useState('')
  const [stats, setStats] = useState({ days: {} })

  const refresh = useCallback(async () => {
    setStatus(await nb.status())
    setStats(await nb.stats())
  }, [])
  useEffect(() => {
    if (!isNative) return
    refresh()
    nativePhone.listApps().then(r => setApps(r.apps)).catch(() => setApps([]))
    const v = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', v)
    return () => document.removeEventListener('visibilitychange', v)
  }, [refresh])

  const usage = useMemo(() => {
    const m = {}
    Object.values(phone.days).forEach(d => Object.entries(d.apps || {}).forEach(([k, v]) => { m[k] = (m[k] || 0) + v.ms }))
    return m
  }, [phone.days])
  const sorted = useMemo(() => (apps || [])
    .filter(a => !q || a.label.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (usage[b.pkg] || 0) - (usage[a.pkg] || 0) || a.label.localeCompare(b.label)), [apps, q, usage])
  const chosen = new Map(blocker.apps.map(a => [a.pkg, a]))
  const setApp = (a, patch) => {
    const list = chosen.has(a.pkg)
      ? (patch === null ? blocker.apps.filter(x => x.pkg !== a.pkg) : blocker.apps.map(x => (x.pkg === a.pkg ? { ...x, ...patch } : x)))
      : [...blocker.apps, { pkg: a.pkg, label: a.label, limit: 0, ...patch }]
    updateBlocker({ apps: list })
  }
  const ready = status.overlay && status.usage
  const enforced = (goals || []).filter(g => g.enforce && !g.paused && enforceable(g.rule)).length
  const today = stats.days?.[dayKey()] || {}
  const tot = Object.values(today).reduce((s, v) => ({ pauses: s.pauses + (v.pauses || 0), closed: s.closed + (v.closed || 0), opened: s.opened + (v.opened || 0) }), { pauses: 0, closed: 0, opened: 0 })

  if (!isNative) return (
    <Sheet title={tr("Mindful app blocker")} onClose={onClose}>
      <p className="muted">{tr("The app blocker needs the Android app. It shows a calm breathing pause before distracting apps open.")}</p>
    </Sheet>
  )

  return (
    <Sheet title={tr("Mindful app blocker")} onClose={onClose} tall>
      <div className="form">
        <div className="blocker-hero">
          <div className="bh-icon">🛡️</div>
          <p>{tr("When you open a chosen app, you get a short breathing pause first. Then you decide: open it, or let it go.")}</p>
        </div>

        <div className="perms">
          <Perm ok={status.usage} title={tr("Usage access")} text={tr("Detects which app just opened")} action="Allow" onAction={() => nativePhone.openSettings()} />
          <Perm ok={status.overlay} title={tr("Display over other apps")} text={tr("Shows the pause screen on top")} action="Allow" onAction={() => nb.openOverlaySettings()} />
          {blocker.apps.some(a => a.when === 'new') && <Perm ok={status.notif} title={tr("Notification access")} text={tr("Sees whether an app has something new waiting. Never reads the messages.")} action="Allow" onAction={() => nb.openNotifSettings()} />}
        </div>

        <div className="row-between"><div><strong>{tr("Blocker on")}</strong><div className="muted small">{status.running ? tr("Running in the background") : ready ? tr("Off") : tr("Grant both permissions first")}</div></div>
          <Toggle on={blocker.enabled} onChange={v => { if (v && !ready) { toast(tr("Grant both permissions first"), { icon: '🔐' }); return } if (v && !blocker.apps.length && !enforced && !blocker.notebook) { toast(tr("Choose at least one app below"), { icon: '👇' }); return } updateBlocker({ enabled: v }); setTimeout(refresh, 800) }} label={tr("Blocker")} /></div>

        {blocker.enabled && (
          <div className="stats three">
            <div className="card stat-tile"><b>{tot.pauses}</b><span>{tr("pauses today")}</span></div>
            <div className="card stat-tile"><b>{tot.closed}</b><span>{tr("let go")}</span></div>
            <div className="card stat-tile"><b>{tot.opened}</b><span>{tr("opened anyway")}</span></div>
          </div>
        )}

        <GoalHolds goals={goals || []} phone={phone} today={today} />

        <div className="row-between"><div><strong>{tr("Question notebook for Gemini")}</strong><div className="muted small">{tr("Opening Gemini shows a notebook first. Write the question down, then decide tonight if it’s still worth asking.")}</div></div>
          <Toggle on={blocker.notebook} onChange={v => { if (v && !blocker.enabled && !ready) { toast(tr("Grant both permissions first"), { icon: '🔐' }); return } updateBlocker(v && !blocker.enabled ? { notebook: v, enabled: true } : { notebook: v }); setTimeout(refresh, 800) }} label={tr("Question notebook")} /></div>
        {blocker.notebook && <>
          <h3 className="label">{tr("Show my questions on Today from")}</h3>
          <Chips options={[17, 18, 19, 20, 21]} value={blocker.reviewHour} onChange={v => updateBlocker({ reviewHour: v })} render={v => fmtClock(`${v}:00`)} />
        </>}

        <h3 className="label">{tr("Pause length")}</h3>
        <Chips options={[3, 6, 10, 15]} value={blocker.pauseSec} onChange={v => updateBlocker({ pauseSec: v })} render={v => `${v}s`} />
        <h3 className="label">{tr("After opening anyway, leave me alone for")}</h3>
        <Chips options={[5, 10, 15, 30]} value={blocker.allowMin} onChange={v => updateBlocker({ allowMin: v })} render={v => `${v} min`} />
        <div className="row-between"><div><strong>{tr("Hard block during focus")}</strong><div className="muted small">{tr("No “open anyway” while a focus round runs")}</div></div>
          <Toggle on={blocker.strictFocus} onChange={v => updateBlocker({ strictFocus: v })} label={tr("Strict focus")} /></div>

        <h3 className="label">{tr("Apps ({blocker_apps_length} chosen)", { blocker_apps_length: blocker.apps.length })}</h3>
        <input className="search" value={q} onChange={e => setQ(e.target.value)} placeholder={tr("Search apps")} />
        {apps === null && <p className="muted">{tr("Loading apps…")}</p>}
        <div className="app-pick">
          {sorted.map(a => {
            const c = chosen.get(a.pkg)
            return (
              <div key={a.pkg} className={`pick-row ${c ? 'on' : ''}`}>
                <img className="app-icon" alt="" src={`data:image/png;base64,${a.icon}`} />
                <div className="grow"><b>{a.label}</b>
                  <div className="muted small">{usage[a.pkg] ? tr("{v1} min/day", { v1: Math.round(usage[a.pkg] / 60000 / Math.max(1, Object.keys(phone.days).length)) }) : ' '}{!c && SUGGEST.test(a.pkg) ? tr(" · often distracting") : ''}</div>
                  {c && <div className="limit-row"><span className="muted small">{tr("Daily limit")}</span>
                    {[0, 15, 30, 60].map(m => <button key={m} className={`mini-chip ${c.limit === m ? 'on' : ''}`} onClick={() => setApp(a, { limit: m })}>{m ? `${m}m` : tr("None")}</button>)}</div>}
                  {c && <AppWhen c={c} set={patch => setApp(a, patch)} />}
                </div>
                <Toggle on={!!c} onChange={v => setApp(a, v ? {} : null)} label={a.label} />
              </div>
            )
          })}
        </div>
        <p className="muted small">{tr("Some phones (Xiaomi, Samsung, OnePlus) stop background services to save battery. If the pause stops appearing, set Daylily to “Unrestricted” in Settings → Apps → Battery.")}</p>
      </div>
    </Sheet>
  )
}
