// Play Store screenshots: 1080x1920 phone shots of six key screens from the seeded data in screens.mjs.
//
//   SCREENS_PORT=4430 SCREENS_CDP=9430 node --experimental-websocket scripts/store-shots.mjs [--no-build] [--theme=light]
//
// Writes store/shots/01-today.png … 06-insights.png. Needs Chrome/Chromium on PATH.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = 'store/shots', PORT = Number(process.env.SCREENS_PORT || 4318), CDP = Number(process.env.SCREENS_CDP || 9334)
const BASE = `http://localhost:${PORT}/meditation-habit-tracker/`
const theme = (process.argv.find(a => a.startsWith('--theme=')) || '--theme=dark').slice(8)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const browser = ['google-chrome', 'chromium', 'chromium-browser'].find(b => spawnSync('which', [b]).status === 0)
if (!browser) { console.log('store-shots: no Chrome/Chromium found'); process.exit(1) }
if (typeof WebSocket === 'undefined') { console.error('store-shots: run with node --experimental-websocket (or Node 22+)'); process.exit(1) }
if (!process.argv.includes('--no-build')) spawnSync('npm', ['run', 'build'], { stdio: 'inherit' })
mkdirSync(OUT, { recursive: true })

// reuse the seeded user from screens.mjs (the text between the seed header and the CDP client)
const src = readFileSync(new URL('./screens.mjs', import.meta.url), 'utf8')
const seedCode = src.slice(src.indexOf('const key = n =>'), src.indexOf('// ---- tiny CDP client'))
const SEED = new Function(`${seedCode}; return SEED`)()

const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true })
const profile = join(tmpdir(), `ch-screens-store-${process.pid}`)
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${CDP}`, '--no-first-run', '--no-sandbox', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', detached: true })
let finishing = false
const done = code => { finishing = true; for (const p of [preview, chrome]) { try { process.kill(-p.pid) } catch { p.kill() } } try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* swept next run */ } process.exit(code) }
preview.on('exit', code => { if (!finishing) { console.error(`store-shots: vite preview on port ${PORT} exited (${code}); is the port in use? set SCREENS_PORT`); done(1) } })
process.on('SIGINT', () => done(130)); process.on('SIGTERM', () => done(143)); process.on('SIGHUP', () => done(129))

try {
  for (let i = 0; i < 40; i++) { if (await fetch(BASE).then(r => r.ok).catch(() => false)) break; await sleep(250) }
  let tabs
  for (let i = 0; i < 40 && !tabs; i++) { await sleep(250); tabs = await fetch(`http://127.0.0.1:${CDP}/json`).then(r => r.json()).catch(() => null) }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl)
  await new Promise(r => ws.addEventListener('open', r))
  let id = 0; const pend = {}, problems = []
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data)
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id] }
    if (m.method === 'Runtime.exceptionThrown') problems.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`.slice(0, 300))
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(`console.error: ${JSON.stringify(m.params.args.map(a => a.value ?? a.description))}`.slice(0, 300))
  })
  const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })) })
  const ev = async expr => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value
  // 360x640 CSS px at 3x = 1080x1920
  const shot = async name => {
    await ev(`(() => { let s = document.getElementById('no-toasts'); if (!s) { s = document.createElement('style'); s.id = 'no-toasts'; document.head.appendChild(s) } s.textContent = '.toasts { display: none !important }' })()`) // transient toasts would cover the headings
    await sleep(500)
    const r = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'))
  }
  const tab = name => ev(`(() => { const b = [...document.querySelectorAll('.tabbar button')].find(b => b.textContent.includes(${JSON.stringify(name)})); b?.click(); return !!b })()`)
  const seg = name => ev(`(() => { const b = [...document.querySelectorAll('.segmented button, .seg button, [role=tablist] button')].find(b => b.textContent.trim() === ${JSON.stringify(name)}); b?.click(); return !!b })()`)

  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 3, mobile: true })
  await send('Page.navigate', { url: BASE }); await sleep(1500)
  const seed = Object.entries({ ...SEED, 'ch.settings': { onboarded: true, name: 'Sam', theme, goals: ['focus', 'calm'] } }).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`).join('')
  await ev(`localStorage.clear(); ${seed} location.reload()`); await sleep(2200)
  await shot('01-today')
  for (const [t, s, name] of [['Habits', null, '02-habits'], ['Focus', 'Tasks', '03-tasks'], ['Focus', 'Focus', '04-focus'], ['Mind', null, '05-mind'], ['Insights', 'Week', '06-insights']]) {
    if (!(await tab(t))) problems.push(`missing tab ${t}`)
    await sleep(500)
    if (s && !(await seg(s))) problems.push(`missing view ${t} → ${s}`)
    await sleep(500)
    await ev('window.scrollTo(0, 0)')
    await shot(name)
  }
  ws.close()
  console.log(problems.length ? `store-shots: ${problems.length} problem(s)\n  ${problems.join('\n  ')}` : `store-shots: ok (${theme}), 6 screenshots in ${OUT}/`)
  done(problems.length ? 1 : 0)
} catch (e) { console.error('store-shots:', e); done(1) }
