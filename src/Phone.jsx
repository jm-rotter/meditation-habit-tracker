import { useCallback, useEffect, useMemo, useState } from 'react'
import { useData } from './data.jsx'
import { analyze, CATS, CAT_NAMES, fmtClock, fmtDur, fmtHour, isAttention } from './phone.js'
import { APK_URL, RELEASES_URL, isFromPlay, isNative, phone as nativePhone } from './native.js'
import { dayKey, parseKey } from './store.js'
import { Chips, Ring, Sheet } from './ui.jsx'
import { useUX, haptic } from './ux.jsx'
import { parseGoal, describeRule } from './goalParse.js'
import { suggestGoals, dismissUntil } from './goalSuggest.js'
import Icon from './Icon.jsx'
import { tr } from './i18n.js'

function AppIcon({ app }) {
  return app.icon
    ? <img className="app-icon" alt="" src={`data:image/png;base64,${app.icon}`} />
    : <span className="app-icon fallback" style={{ background: CATS[app.cat] }}>{app.label[0]?.toUpperCase()}</span>
}

function NotAvailable() {
  return (
    <div className="card phone-gate">
      <div className="gate-emoji">📱</div>
      <h2 className="serif">{tr("Phone insights need the Android app")}</h2>
      <p className="muted">{tr("You’re using the web version. Browsers can’t see which apps you use. The Android app reads your screen time on the device and adds the mindful app blocker and home-screen widget. Nothing is uploaded.")}</p>
      <ol className="steps">
        <li>{tr("Tap the button below to download")} <b>{tr("CalmHabits.apk")}</b>.</li>
        <li>{tr("Open it and allow installing from your browser when Android asks.")}</li>
        <li>{tr("Open Daylily → Insights → Phone and grant usage access.")}</li>
      </ol>
      {!isFromPlay && <a className="primary" href={APK_URL} download><Icon name="download" size={18} /> {tr("Download the Android app")}</a>}
      {!isFromPlay && <a className="muted small" href={RELEASES_URL} target="_blank" rel="noreferrer">{tr("Release notes and older versions")}</a>}
      <p className="muted small">{tr("Your data in this web version stays in this browser. Use Settings → Export / Import to move it into the app.")}</p>
    </div>
  )
}

function NeedAccess({ onGrant, checking }) {
  return (
    <div className="card phone-gate">
      <div className="gate-emoji">🔐</div>
      <h2 className="serif">{tr("Allow usage access")}</h2>
      <p className="muted">{tr("Android requires you to switch this on yourself. Daylily only reads")} <b>{tr("which apps were open and for how long")}</b>{tr(", plus screen on/off and unlock counts.")}</p>
      <ol className="steps">
        <li>{tr("Tap the button below to open Android settings.")}</li>
        <li>{tr("Choose")} <b>{tr("Daylily")}</b> {tr("in the list.")}</li>
        <li>{tr("Turn on")} <b>{tr("Permit usage access")}</b>{tr(", then come back.")}</li>
      </ol>
      <button className="primary" onClick={onGrant}>{tr("Open usage access settings")}</button>
      {checking && <p className="muted small">{tr("Checking…")}</p>}
      <p className="muted small">{tr("Everything stays on this device. You can revoke access any time in the same settings page.")}</p>
    </div>
  )
}

export default function Phone({ openBlocker }) {
  const { phone, mergePhone, setAppCategory, settings, updateSettings, minutesByDay, moods, goals, addGoal, removeGoal } = useData()
  const { toast } = useUX()
  const [granted, setGranted] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [range, setRange] = useState(7)
  const [pickDay, setPickDay] = useState(dayKey())
  const [appSheet, setAppSheet] = useState(null)

  const sync = useCallback(async () => {
    setBusy(true); setError('')
    try {
      const ok = await nativePhone.hasAccess()
      setGranted(ok)
      if (ok) mergePhone(await nativePhone.getUsage(31))
    } catch (e) { setError(e?.message || 'Could not read usage data') }
    setBusy(false)
  }, [mergePhone])

  useEffect(() => {
    if (!isNative) return
    sync()
    const onVis = () => { if (document.visibilityState === 'visible') sync() }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [sync])

  const sessionMinutes = minutesByDay
  const A = useMemo(() => analyze({ phoneDays: phone.days, apps: phone.apps, overrides: phone.overrides, n: range, sessionMinutes, moods, screenGoalMin: settings.screenGoal }),
    [phone, range, sessionMinutes, moods, settings.screenGoal])

  const today0 = dayKey()
  const tryGoals = useMemo(() => suggestGoals(phone.days, phone.apps, goals, today0, settings.goalSuggestHidden), [phone.days, phone.apps, goals, today0, settings.goalSuggestHidden])
  const addSuggested = s => {
    const rule = parseGoal(s.goalText, phone.apps)
    const g = addGoal({ text: rule.text, rule }); haptic()
    toast(tr("Goal added: {v1}", { v1: describeRule(rule) }), { icon: '🎯', action: { label: 'Undo', onClick: () => removeGoal(g.id) } })
  }
  const hideSuggested = s => {
    const prev = settings.goalSuggestHidden?.[s.key]
    updateSettings(st => ({ goalSuggestHidden: { ...st.goalSuggestHidden, [s.key]: dismissUntil(today0) } }))
    toast(tr("Hidden for 30 days"), { icon: '🙈', action: { label: 'Undo', onClick: () => updateSettings(st => { const h = { ...st.goalSuggestHidden }; if (prev) h[s.key] = prev; else delete h[s.key]; return { goalSuggestHidden: h } }) } })
  }

  const hasStored = Object.keys(phone.days).length > 0
  if (!isNative && !hasStored) return <NotAvailable />
  if (isNative && granted === false && !hasStored) return <NeedAccess onGrant={() => nativePhone.openSettings()} checking={busy} />

  const goalMs = settings.screenGoal * 60000
  const series = A.series || []
  const maxMs = Math.max(goalMs, ...series.map(d => d?.totalMs || 0), 1)
  const sel = phone.days[pickDay]
  const selTop = sel ? Object.entries(sel.apps).sort((a, b) => b[1].ms - a[1].ms).slice(0, 4) : []
  const today = A.today

  return (
    <div className="phone">
      {isNative && granted === false && <NeedAccess onGrant={() => nativePhone.openSettings()} checking={busy} />}
      <div className="sync-row">
        <Chips options={[7, 14, 30]} value={range} onChange={setRange} render={d => `${d} days`} />
        {isNative && <button className="ghost small-btn" onClick={sync} disabled={busy}>{busy ? tr("Syncing…") : tr("Refresh")}</button>}
      </div>
      {error && <p className="toast err">{error}</p>}
      {!A.haveData && <p className="muted center pad">{tr("No usage data for this period yet")}{isNative ? tr(". Pull to refresh in a moment.") : '.'}</p>}

      {A.haveData && <>
        <div className="card hero-card">
          <Ring value={goalMs ? (today?.totalMs || 0) / goalMs : 0} size={116}>
            <b className="big-num">{today ? fmtDur(today.totalMs) : '–'}</b><span className="muted small">{tr("today")}</span>
          </Ring>
          <div className="hero-side">
            <div className="muted small">{tr("Daily average")}</div>
            <div className="hero-val">{fmtDur(A.avgDaily)}</div>
            {A.prevAvgDaily != null && <div className={`delta ${A.avgDaily <= A.prevAvgDaily ? 'good' : 'warn'}`}>{A.avgDaily <= A.prevAvgDaily ? '▼' : '▲'} {tr("{v1}% vs previous {range} days", { v1: Math.abs(Math.round(((A.avgDaily - A.prevAvgDaily) / A.prevAvgDaily) * 100)), range })}</div>}
            <div className="muted small">{tr("{v1} pickups/day", { v1: Math.round(A.unlocksAvg) })}</div>
          </div>
        </div>

        <h2 className="section">{tr("Daily screen time")}</h2>
        <div className="card">
          <div className="bars phone-bars" role="img" aria-label={tr("Screen time per day")}>
            {series.map((d, i) => {
              const k = A.keys[i], ms = d?.totalMs || 0
              return (
                <button key={k} className={`bar-col ${k === pickDay ? 'sel' : ''}`} onClick={() => setPickDay(k)}>
                  <span className="bar-val">{range <= 14 && ms ? Math.round(ms / 360000) / 10 : ''}</span>
                  <div className="bar-track"><i className={goalMs && ms > goalMs ? 'over' : ''} style={{ height: `${(ms / maxMs) * 100}%` }} />
                    {goalMs > 0 && <u style={{ bottom: `${(goalMs / maxMs) * 100}%` }} />}</div>
                  {range <= 14 && <small>{parseKey(k).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</small>}
                </button>
              )
            })}
          </div>
          <div className="muted small between"><span>{tr("hours per day")}{goalMs ? tr(" · dashed = goal") : ''}</span><span>{tr("tap a bar")}</span></div>
          {sel && sel.available && (
            <div className="day-detail">
              <b>{parseKey(pickDay).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</b>
              <span className="muted"> · {fmtDur(sel.totalMs)} · {sel.unlocks || sel.screenOns} {tr("pickups")}</span>
              <div className="mini-apps">{selTop.map(([pkg, v]) => <span key={pkg} className="mini-app"><AppIcon app={{ ...(phone.apps[pkg] || { label: pkg }), cat: 'Other' }} /> {fmtDur(v.ms)}</span>)}</div>
            </div>
          )}
          <div className="goal-row"><span className="muted small">{tr("Daily limit")}</span>
            <Chips options={[0, 120, 180, 240, 300]} value={settings.screenGoal} onChange={v => updateSettings({ screenGoal: v })} render={v => (v ? `${v / 60}h` : 'Off')} /></div>
        </div>

        <h2 className="section">{tr("Where your time goes")}</h2>
        <div className="card">
          <div className="stack">{A.categories.map(c => <i key={c.cat} style={{ width: `${c.share * 100}%`, background: c.color }} title={`${c.cat} ${Math.round(c.share * 100)}%`} />)}</div>
          <div className="cat-list">
            {A.categories.slice(0, 8).map(c => (
              <div key={c.cat} className="cat-row"><i style={{ background: c.color }} />
                <span className="grow">{c.cat}{isAttention(c.cat) && <small className="muted"> {tr("· attention-heavy")}</small>}</span>
                <span className="muted">{tr("{v1}/day", { v1: fmtDur(c.ms / A.baseDays) })}</span><b>{Math.round(c.share * 100)}%</b></div>
            ))}
          </div>
        </div>

        {tryGoals.length > 0 && <>
          <h2 className="section">{tr("Try a goal")}</h2>
          <div className="card list-card">
            {tryGoals.map(s => (
              <div key={s.key} className="row-item goal-suggest">
                <div className="grow"><div className="app-name">{s.headline}</div><div className="muted small">{describeRule(parseGoal(s.goalText, phone.apps))}</div></div>
                <button type="button" className="chip on" onClick={() => addSuggested(s)}>{tr("Add goal")}</button>
                <button type="button" className="icon-btn" aria-label={tr("Hide suggestion for {s_app}", { s_app: s.app })} onClick={() => hideSuggested(s)}><Icon name="x" size={16} /></button>
              </div>
            ))}
          </div>
        </>}

        <h2 className="section">{tr("Top apps")}</h2>
        <div className="card list-card">
          {A.apps.slice(0, 12).map(a => (
            <button key={a.pkg} className="row-item app-row" onClick={() => setAppSheet(a)}>
              <AppIcon app={a} />
              <div className="grow"><div className="app-name">{a.label}</div>
                <div className="share"><i style={{ width: `${Math.max(3, a.share * 100 / (A.apps[0].share || 1))}%`, background: CATS[a.cat] }} /></div>
                <div className="muted small">{tr("{a_cat} · {v1} opens/day", { a_cat: a.cat, v1: Math.round(a.launchesPerDay) })}{a.msPerLaunch ? tr(" · {v1} each", { v1: fmtDur(a.msPerLaunch) }) : ''}</div></div>
              <div className="app-time"><b>{fmtDur(a.msPerDay)}</b>
                {a.delta != null && Math.abs(a.delta) >= 0.1 && <small className={a.delta > 0 ? 'warn' : 'good'}>{a.delta > 0 ? '▲' : '▼'}{Math.abs(Math.round(a.delta * 100))}%</small>}</div>
            </button>
          ))}
        </div>

        <h2 className="section">{tr("Time of day")}</h2>
        <div className="card">
          <div className="hours" role="img" aria-label={tr("Average minutes per hour of day")}>
            {A.hourly.map((m, h) => <div key={h} className="hour-col"><i className={`${h < 5 ? 'night' : ''} ${h === A.peakHour ? 'peak' : ''}`} style={{ height: `${(m / Math.max(1, ...A.hourly)) * 100}%` }} title={tr("{v1}: {v2} min", { v1: fmtHour(h), v2: Math.round(m) })} /></div>)}
          </div>
          <div className="hour-axis muted small"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>
          <p className="muted small">{tr("Peak:")} <b>{fmtHour(A.peakHour)}</b> {tr("({v1} min) · Late night (12–5am):", { v1: Math.round(A.hourly[A.peakHour]) })} <b>{fmtDur(A.nightAvgMs)}</b>{tr("/day")}</p>
        </div>

        <h2 className="section">{tr("How you use it")}</h2>
        <div className="stats">
          <div className="card stat-tile"><Icon name="sparkle" /><b>{Math.round(A.unlocksAvg)}</b><span>{tr("pickups a day")}</span></div>
          <div className="card stat-tile"><Icon name="clock" /><b>{fmtDur(A.avgSessionMs)}</b><span>{tr("avg time per pickup")}</span></div>
          <div className="card stat-tile"><Icon name="flame" /><b>{Math.round(A.microShare * 100)}%</b><span>{tr("quick checks (<30s)")}</span></div>
          <div className="card stat-tile"><Icon name="chart" /><b>{fmtDur(A.longestMs)}</b><span>{tr("longest stretch")}</span></div>
          <div className="card stat-tile"><Icon name="moon" /><b>{A.firstOnAvg != null ? fmtClock(A.firstOnAvg) : '–'}</b><span>{tr("first pickup")}</span></div>
          <div className="card stat-tile"><Icon name="moon" /><b>{A.lastOffAvg != null ? fmtClock(A.lastOffAvg) : '–'}</b><span>{tr("last screen-off")}</span></div>
        </div>

        {isNative && openBlocker && (
          <button className="card blocker-cta" onClick={openBlocker}>
            <span className="bh-icon">🛡️</span>
            <div className="grow"><b>{tr("Take back your attention")}</b><div className="muted small">{tr("Add a calm breathing pause before")} {A.apps.find(a => isAttention(a.cat))?.label || tr("distracting apps")} {tr("opens")}</div></div>
            <Icon name="chevron" />
          </button>
        )}

        <h2 className="section">{tr("What we noticed")}</h2>
        <div className="insights">
          {A.insights.map((x, i) => <div key={i} className={`card insight ${x.tone}`}><span className="insight-emoji">{x.emoji}</span><p>{x.text}</p></div>)}
        </div>
        <p className="muted small center">{tr("All analysis happens on your device. History is kept in this app beyond Android’s own retention window, so it keeps growing over time.")}</p>
      </>}

      {appSheet && (
        <Sheet title={appSheet.label} onClose={() => setAppSheet(null)}>
          <div className="app-sheet-head"><AppIcon app={appSheet} /><div><b>{tr("{v1}/day", { v1: fmtDur(appSheet.msPerDay) })}</b><div className="muted small">{tr("{v1}% of your time · {v2} opens a day", { v1: Math.round(appSheet.share * 100), v2: Math.round(appSheet.launchesPerDay) })}</div></div></div>
          <h3 className="label">{tr("Category")}</h3>
          <div className="chips wrap">{CAT_NAMES.map(c => <button key={c} className={`chip ${appSheet.cat === c ? 'on' : ''}`} onClick={() => { setAppCategory(appSheet.pkg, c); setAppSheet(null) }}>{c}</button>)}</div>
          <p className="muted small">{tr("Recategorise if we guessed wrong. Totals update instantly.")}</p>
        </Sheet>
      )}
    </div>
  )
}
