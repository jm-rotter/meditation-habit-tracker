import { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { blocker as nb, isNative, phone as nativePhone } from './native.js'
import { dayKey } from './store.js'
import { Chips, Sheet, Toggle } from './ui.jsx'
import { useUX } from './ux.jsx'
import Icon from './Icon.jsx'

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

export default function BlockerSetup({ onClose }) {
  const { blocker, updateBlocker, phone } = useData()
  const { toast } = useUX()
  const [status, setStatus] = useState({ overlay: false, usage: false, running: false })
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
  const today = stats.days?.[dayKey()] || {}
  const tot = Object.values(today).reduce((s, v) => ({ pauses: s.pauses + (v.pauses || 0), closed: s.closed + (v.closed || 0), opened: s.opened + (v.opened || 0) }), { pauses: 0, closed: 0, opened: 0 })

  if (!isNative) return (
    <Sheet title="Mindful app blocker" onClose={onClose}>
      <p className="muted">The app blocker needs the Android app. It shows a calm breathing pause before distracting apps open.</p>
    </Sheet>
  )

  return (
    <Sheet title="Mindful app blocker" onClose={onClose} tall>
      <div className="form">
        <div className="blocker-hero">
          <div className="bh-icon">🛡️</div>
          <p>When you open a chosen app, you get a short breathing pause first. Then you decide: open it, or let it go.</p>
        </div>

        <div className="perms">
          <Perm ok={status.usage} title="Usage access" text="Detects which app just opened" action="Allow" onAction={() => nativePhone.openSettings()} />
          <Perm ok={status.overlay} title="Display over other apps" text="Shows the pause screen on top" action="Allow" onAction={() => nb.openOverlaySettings()} />
        </div>

        <div className="row-between"><div><strong>Blocker on</strong><div className="muted small">{status.running ? 'Running in the background' : ready ? 'Off' : 'Grant both permissions first'}</div></div>
          <Toggle on={blocker.enabled} onChange={v => { if (v && !ready) { toast('Grant both permissions first', { icon: '🔐' }); return } if (v && !blocker.apps.length) { toast('Choose at least one app below', { icon: '👇' }); return } updateBlocker({ enabled: v }); setTimeout(refresh, 800) }} label="Blocker" /></div>

        {blocker.enabled && (
          <div className="stats three">
            <div className="card stat-tile"><b>{tot.pauses}</b><span>pauses today</span></div>
            <div className="card stat-tile"><b>{tot.closed}</b><span>let go</span></div>
            <div className="card stat-tile"><b>{tot.opened}</b><span>opened anyway</span></div>
          </div>
        )}

        <h3 className="label">Pause length</h3>
        <Chips options={[3, 6, 10, 15]} value={blocker.pauseSec} onChange={v => updateBlocker({ pauseSec: v })} render={v => `${v}s`} />
        <h3 className="label">After opening anyway, leave me alone for</h3>
        <Chips options={[5, 10, 15, 30]} value={blocker.allowMin} onChange={v => updateBlocker({ allowMin: v })} render={v => `${v} min`} />
        <div className="row-between"><div><strong>Hard block during focus</strong><div className="muted small">No “open anyway” while a focus round runs</div></div>
          <Toggle on={blocker.strictFocus} onChange={v => updateBlocker({ strictFocus: v })} label="Strict focus" /></div>

        <h3 className="label">Apps ({blocker.apps.length} chosen)</h3>
        <input className="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search apps" />
        {apps === null && <p className="muted">Loading apps…</p>}
        <div className="app-pick">
          {sorted.map(a => {
            const c = chosen.get(a.pkg)
            return (
              <div key={a.pkg} className={`pick-row ${c ? 'on' : ''}`}>
                <img className="app-icon" alt="" src={`data:image/png;base64,${a.icon}`} />
                <div className="grow"><b>{a.label}</b>
                  <div className="muted small">{usage[a.pkg] ? `${Math.round(usage[a.pkg] / 60000 / Math.max(1, Object.keys(phone.days).length))} min/day` : ' '}{!c && SUGGEST.test(a.pkg) ? ' · often distracting' : ''}</div>
                  {c && <div className="limit-row"><span className="muted small">Daily limit</span>
                    {[0, 15, 30, 60].map(m => <button key={m} className={`mini-chip ${c.limit === m ? 'on' : ''}`} onClick={() => setApp(a, { limit: m })}>{m ? `${m}m` : 'None'}</button>)}</div>}
                </div>
                <Toggle on={!!c} onChange={v => setApp(a, v ? {} : null)} label={a.label} />
              </div>
            )
          })}
        </div>
        <p className="muted small">Some phones (Xiaomi, Samsung, OnePlus) stop background services to save battery. If the pause stops appearing, set Calm Habits to “Unrestricted” in Settings → Apps → Battery.</p>
      </div>
    </Sheet>
  )
}
