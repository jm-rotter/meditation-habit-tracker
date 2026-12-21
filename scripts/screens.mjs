// UI smoke test: renders every main screen at phone size in dark and light themes with seeded
// data, saves screenshots to .screens/, and fails if the app throws or logs an error.
//
//   node --experimental-websocket scripts/screens.mjs            (builds first unless --no-build)
//
// Needs Google Chrome or Chromium on PATH. Used by scripts/check.sh and by review agents.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const OUT = '.screens', PORT = Number(process.env.SCREENS_PORT || 4318), BASE = `http://localhost:${PORT}/meditation-habit-tracker/`
const sleep = ms => new Promise(r => setTimeout(r, ms))
const browser = ['google-chrome', 'chromium', 'chromium-browser'].find(b => spawnSync('which', [b]).status === 0)
if (!browser) { console.log('screens: no Chrome/Chromium found, skipping'); process.exit(0) }
if (typeof WebSocket === 'undefined') { console.error('screens: run with node --experimental-websocket (or Node 22+)'); process.exit(1) }
if (!process.argv.includes('--no-build')) spawnSync('npm', ['run', 'build'], { stdio: 'inherit' })
mkdirSync(OUT, { recursive: true })
for (const n of readdirSync(OUT)) if (n.endsWith('.png')) rmSync(join(OUT, n)) // no stale shots from earlier runs

// detached: own process group, so killing it also stops the node child behind npx (otherwise previews pile up)
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore', detached: true })
const procs = [preview], profiles = []
// sweep Chrome profiles left by runs that were killed before they could clean up (pid no longer alive)
const alive = pid => { try { process.kill(pid, 0); return true } catch { return false } }
for (const n of readdirSync(tmpdir())) { const m = /^ch-screens-.*-(\d+)$/.exec(n); if (m && !alive(Number(m[1]))) try { rmSync(join(tmpdir(), n), { recursive: true, force: true }) } catch { /* ignore */ } }
let finishing = false
const done = code => { finishing = true; procs.forEach(p => { try { process.kill(-p.pid) } catch { p.kill() } }); profiles.forEach(d => { try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Chrome still closing; the next run's sweep removes it */ } }); process.exit(code) }
// if our own preview dies (e.g. the port is taken), stop instead of screenshotting someone else's server
preview.on('exit', code => { if (!finishing) { console.error(`screens: vite preview on port ${PORT} exited (${code}); is the port in use? set SCREENS_PORT`); done(1) } })
process.on('SIGINT', () => done(130)); process.on('SIGTERM', () => done(143)); process.on('SIGHUP', () => done(129))

// ---- seed data: a realistic user a few weeks in ----
const key = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const now = Date.now()
const doneOn = keys => Object.fromEntries(keys.map(k => [k, true]))
const SEED = {
  'ch.sleep': Object.fromEntries([-1, -2, -3, -4, -5, -6].map((d, i) => { const w = new Date(); w.setHours(7, 0, 0, 0); w.setDate(w.getDate() + d + 1); const b = w.getTime() - (8 - (i % 3) * 0.5) * 36e5; return [key(d + 1), { bed: b, wake: w.getTime(), ms: w.getTime() - b, source: 'manual', confirmed: true }] })),
  'ch.habits': [
    { id: 'h1', name: 'Meditate', icon: '🧘', color: '#7ee0c3', auto: 'meditate', created: key(-40), done: {} },
    { id: 'h2', name: 'Evening stretch', icon: '🌿', color: '#ff9eb5', created: key(-40), done: doneOn([0, -1, -2, -4, -5, -7, -8].map(key)), remind: '21:00' },
    { id: 'h3', name: 'Run', icon: '🏃', color: '#ffcf7a', created: key(-40), schedule: { type: 'days', days: [1, 3, 5] }, done: doneOn([-2, -4, -7, -9].map(key)) },
    { id: 'h4', name: 'Call a friend', icon: '📞', color: '#8ab4ff', created: key(-40), schedule: { type: 'weekly', count: 2 }, done: doneOn([-1, -3].map(key)) },
  ],
  'ch.tasks': [
    { id: 't1', title: 'Finish the project proposal', urgent: true, important: true, due: key(-1), done: false, created: now - 9e7, est: 3, subtasks: [{ id: 's1', title: 'Outline', done: true }, { id: 's2', title: 'Draft', done: false }], tags: ['work'] },
    { id: 't2', title: 'Call the dentist', urgent: true, important: false, due: key(0), time: '15:30', done: false, created: now - 8e7 },
    { id: 't3', title: 'Morning pages', important: true, due: key(0), repeat: { every: 'day' }, done: false, created: now - 7e7, tags: ['self'] },
    { id: 't4', title: 'Gym', important: true, due: key(2), time: '07:00', repeat: { every: 'week', days: [1, 3, 5] }, done: false, created: now - 4e7 },
    { id: 't5', title: 'Read “Deep Work”', important: true, done: false, created: now - 1e7 },
    { id: 't6', title: 'Reply to Sam', urgent: true, done: true, doneAt: now - 3600e3, created: now - 9e7 },
  ],
  'ch.sessions': [[1, 'Mindful Breathing', 'guided'], [2, 'Calm Breath', 'breath'], [3, 'Morning Clarity', 'guided'], [5, 'Mindful Breathing', 'guided'], [6, 'Silent Timer', 'silent']].map(([i, title, kind]) => ({ id: `m${i}`, date: key(-i), ts: now - i * 864e5, minutes: 10, title, kind, completed: true })),
  'ch.programs': { calm7: { started: now - 3 * 864e5, done: { 0: key(-3), 1: key(-1) } } },
  'ch.focus': [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ id: `f${i}`, date: key(-i), ts: new Date(new Date(now - i * 864e5).setHours(9, 40, 0, 0)).getTime(), minutes: 25, label: 'Finish the project proposal', taskId: 't1', completed: true })),
  'ch.moods': { [key(-1)]: 4, [key(-2)]: 3, [key(-3)]: 4, [key(-5)]: 2 },
  'ch.journal': [
    { id: 'j1', date: key(-1), ts: now - 864e5, prompt: 'What went well today?', text: 'Got the outline done and went for a run.', mood: 4 },
    { id: 'j2', date: key(-2), ts: now - 2 * 864e5, prompt: 'Three good things', text: '1. Sunny walk at lunch\n2. Sam called\n3. Fresh bread', mood: 3 },
    { id: 'j3', date: key(-3), ts: now - 3 * 864e5, prompt: '', text: 'Slow day. Tired, but I kept the evening stretch going.', mood: 2 },
    { id: 'j4', date: key(-7), ts: now - 7 * 864e5, prompt: 'What are you looking forward to?', text: 'The weekend trip to the coast. I want to leave my phone in the bag and just look at the sea for a while, then find a good café for lunch.', mood: 5 },
    { id: 'j6', date: key(-4), ts: now - 4 * 864e5, prompt: '', text: 'Busy day at work, my boss moved the deadline. Went for a run after.', mood: 2 },
    { id: 'j7', date: key(-5), ts: now - 5 * 864e5, prompt: '', text: 'Work meetings all morning. Quiet evening, early night.', mood: 2 },
    { id: 'j8', date: key(-6), ts: now - 6 * 864e5, prompt: '', text: 'A long run with a friend, felt great.', mood: 5 },
    { id: 'j5', date: key(-40), ts: now - 40 * 864e5, prompt: '', text: 'Started journaling again. Keeping it short.', mood: 3 },
  ],
  // feature: q-friction: question notebook on, one question waiting since yesterday, so the review card shows at any hour
  'ch.blocker': { notebook: true, reviewHour: 18 },
  'ch.questions': [
    { id: 'q1', at: now - 864e5, text: 'Why do cats knead blankets?', status: 'open' },
    { id: 'q2', at: now - 3600e3, text: 'How long does it take to learn basic Japanese kanji?', status: 'open' },
    { id: 'q3', at: now - 2 * 864e5, text: 'Is it bad to swim right after eating?', status: 'dropped', decidedAt: now - 864e5 },
  ],
}

// feature: q-habits-week: a full board for the week table (paused, amount, auto, weekly, days, rest, new, long name)
const WEEK_HABITS = [
  ['Meditate', '🧘', '#7ee0c3', { auto: 'meditate', part: 'morning' }],
  ['Make the bed', '🛏️', '#8ab4ff', { part: 'morning', done: [0, -1, -2, -3, -5, -6] }],
  ['Drink water', '💧', '#7fd3ff', { part: 'morning', goal: { n: 8, unit: 'glasses' }, counts: { [key(0)]: 3, [key(-1)]: 5 }, done: [-2, -3, -4] }],
  ['Journal before breakfast', '✍️', '#c8a8ff', { part: 'morning', done: [-1, -2, -4, -5], skip: [-3] }],
  ['Stretch', '🤸', '#ff9eb5', { part: 'morning', done: [0, -1, -3, -4, -6] }],
  ['Run', '🏃', '#ffcf7a', { part: 'afternoon', schedule: { type: 'days', days: [1, 3, 5] }, done: [-2, -4] }],
  ['Walk after lunch', '🚶', '#9be28a', { part: 'afternoon', done: [-1, -2, -5] }],
  ['Practice Spanish vocabulary', '🇪🇸', '#ffb37a', { part: 'afternoon', done: [0, -1, -2, -3, -4, -5, -6] }],
  ['Inbox zero', '📥', '#8ab4ff', { part: 'afternoon', created: key(-2), done: [-1] }],
  ['Call a friend', '📞', '#8ab4ff', { part: 'evening', schedule: { type: 'weekly', count: 2 }, done: [-1, -3] }],
  ['Read', '📖', '#ff9eb5', { part: 'evening', done: [-3, -4, -6] }],
  ['No phone in bed', '📵', '#c8a8ff', { part: 'evening', pausedFrom: key(-1), pausedUntil: key(3), done: [-2, -3] }],
  ['Floss', '🦷', '#7ee0c3', { part: 'evening', done: [-1, -2, -3, -4, -5, -6] }],
  ['Plan tomorrow', '🗓️', '#ffcf7a', { part: 'evening', done: [-1, -2, -4] }],
  ['Gratitude', '🙏', '#ffb37a', { done: [-1, -5] }],
  ['Tidy for 10 minutes', '🧹', '#9be28a', { schedule: { type: 'days', days: [0, 6] }, done: [-6] }],
].map(([name, icon, color, x], i) => ({ id: `w${i}`, name, icon, color, created: key(-30), ...x, done: doneOn((x.done || []).map(key)), skip: x.skip && doneOn(x.skip.map(key)) }))

// ---- tiny CDP client ----
async function run(theme) {
  const base = Number(process.env.SCREENS_CDP || 9334); const port = theme === 'dark' ? base : base + 1
  const profile = join(tmpdir(), `ch-screens-${theme}-${process.pid}`); profiles.push(profile)
  const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${port}`, '--no-first-run', '--no-sandbox', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', detached: true })
  procs.push(chrome)
  let tabs
  for (let i = 0; i < 40 && !tabs; i++) { await sleep(250); tabs = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).catch(() => null) }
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
  const shot = async name => {
    await sleep(400)
    const h = await ev('Math.max(document.documentElement.scrollHeight, 844)')
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: h, deviceScaleFactor: 1, mobile: true }); await sleep(250)
    const r = await send('Page.captureScreenshot', { format: 'png' })
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    writeFileSync(join(OUT, `${name}-${theme}.png`), Buffer.from(r.result.data, 'base64'))
  }
  const tab = name => ev(`(() => { const b = [...document.querySelectorAll('.tabbar button')].find(b => b.textContent.includes(${JSON.stringify(name)})); b?.click(); return !!b })()`)
  const seg = name => ev(`(() => { const b = [...document.querySelectorAll('.segmented button, .seg button, [role=tablist] button')].find(b => b.textContent.trim() === ${JSON.stringify(name)}); b?.click(); return !!b })()`)

  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await send('Page.navigate', { url: BASE }); await sleep(1500)

  // first run
  await ev(`localStorage.clear(); localStorage.setItem('ch.settings', JSON.stringify({ theme: '${theme}' })); location.reload()`); await sleep(1800)
  await shot('onboarding')
  const obClick = t => ev(`[...document.querySelectorAll('.onboard button')].find(b => b.textContent.includes(${JSON.stringify(t)}))?.click()`) // feature: q-onboarding-goals
  await obClick('Get started'); await sleep(300)
  await ev(`(() => { const t = document.querySelector('.ob-text'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'No Instagram before 11am. Meditate every morning. Be kinder to myself'); t.dispatchEvent(new Event('input', { bubbles: true })) })()`); await sleep(200)
  await shot('onboarding-goals')
  await obClick('Continue'); await sleep(300)
  await shot('onboarding-confirm')
  // seeded user
  const seed = Object.entries({ ...SEED, 'ch.settings': { onboarded: true, name: 'Sam', theme, goals: ['focus', 'calm'] } }).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`).join('')
  await ev(`localStorage.clear(); ${seed} location.reload()`); await sleep(2000)
  await shot('today')
  if (await ev(`(() => { const c = document.querySelector('.q-list'); c?.scrollIntoView({ block: 'center' }); return !!c })()`)) { await sleep(400); await shot('today-questions'); await ev(`window.scrollTo(0, 0)`) }
  else problems.push('Today: question review card missing')
  if (await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Fit into my day')); b?.click(); return !!b })()`)) { await sleep(500); await shot('today-fit'); await ev(`document.querySelector('.sheet-close, [aria-label="Close"]')?.click()`); await sleep(300) }
  const screens = [['Habits', null, 'habits'], ['Habits', 'Journal', 'journal'], ['Focus', 'Focus', 'focus'], ['Focus', 'Tasks', 'tasks'], ['Mind', null, 'mind'], ['Insights', 'Week', 'insights-review-week'], ['Insights', 'Month', 'insights-review-month'], ['Insights', 'Trends', 'insights-trends'], ['Insights', 'Phone', 'insights-phone']]
  for (const [t, s, name] of screens) {
    if (!(await tab(t))) problems.push(`missing tab ${t}`)
    await sleep(500)
    if (s && !(await seg(s))) problems.push(`missing view ${t} → ${s}`)
    await sleep(500)
    await shot(name)
    // feature: q-focus-tasks-trim: the focus log is a sheet opened from the line under Start
    if (name === 'focus' && await ev(`(() => { const b = document.querySelector('.focus-log-line'); b?.click(); return !!b })()`)) { await sleep(500); await shot('focus-log'); await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await sleep(300) }
    if (name === 'insights-trends' && await ev(`(() => { const b = document.querySelector('.cs-main'); b?.click(); return !!b })()`)) { await sleep(400); await shot('insights-trends-open') }
    if (name === 'insights-trends' && await ev(`(() => { const b = document.querySelector('.sleep-bar'); b?.click(); return !!b })()`)) { await sleep(500); await shot('sleep-edit'); await ev(`document.querySelector('.sheet-close, [aria-label="Close"]')?.click()`); await sleep(300) }
  }
  // journal sheet: mood picker + 'Three good things' mode (closing an empty sheet saves nothing)
  await tab('Habits'); await sleep(400); await seg('Journal'); await sleep(400)
  await ev(`document.querySelector('.write-card')?.click()`); await sleep(500)
  await ev(`[...document.querySelectorAll('.prompt-card .link')].find(b => b.textContent.includes('Three good things'))?.click()`)
  await shot('journal-sheet')
  // feature: q-move-to-day: right-click a task in Focus → Tasks opens 'Move to…'; Escape changes nothing; an option moves it, Undo restores it
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await sleep(400)
  await tab('Focus'); await sleep(400); await seg('Tasks'); await sleep(500)
  const tasksNow = () => ev(`localStorage.getItem('ch.tasks')`)
  const before = await tasksNow()
  const openMove = title => ev(`(() => { const r = [...document.querySelectorAll('.trow')].find(r => r.textContent.includes(${JSON.stringify(title)})); r?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); return !!r })()`)
  if (!(await openMove('Call the dentist'))) problems.push('move: task row not found')
  await sleep(500)
  const sheet = await ev(`(() => { const s = document.querySelector('.sheet-root[aria-label="Move to…"]'); return s && { sub: s.querySelector('.mv-sub')?.textContent, opts: [...s.querySelectorAll('.mv-opt')].map(b => b.getAttribute('aria-label') || b.textContent) } })()`)
  if (!sheet || sheet.opts.length !== 5 || !sheet.sub?.includes('Call the dentist')) problems.push(`move: sheet wrong ${JSON.stringify(sheet)}`)
  await shot('move-sheet')
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await sleep(400)
  if (await ev(`!!document.querySelector('.sheet-root')`) || (await tasksNow()) !== before) problems.push('move: Escape did not close cleanly')
  await openMove('Call the dentist'); await sleep(400)
  const timeBefore = await ev(`JSON.parse(localStorage.getItem('ch.tasks')).find(t => t.id === 't2').time`) // missed timed tasks may already be re-slotted
  await ev(`[...document.querySelectorAll('.mv-opt')].find(b => b.textContent.includes('Next week'))?.click()`); await sleep(400)
  const moved = await ev(`(() => { const t = JSON.parse(localStorage.getItem('ch.tasks')).find(t => t.id === 't2'); return { due: t.due, time: t.time, toast: [...document.querySelectorAll('.toast-pill')].map(x => x.textContent).join('|') } })()`)
  if (!moved.toast.includes('Moved to') || moved.time !== timeBefore || moved.due <= key(1)) problems.push(`move: not moved ${JSON.stringify(moved)}`)
  await ev(`[...document.querySelectorAll('.toast-action')].find(b => b.textContent === 'Undo')?.click()`); await sleep(400)
  if ((await tasksNow()) !== before) problems.push('move: Undo did not restore the task')
  // repeating tasks never offer Someday
  await openMove('Morning pages'); await sleep(400)
  if (await ev(`[...document.querySelectorAll('.mv-opt')].some(b => b.textContent.includes('Someday'))`)) problems.push('move: Someday offered for a repeating task')
  await ev(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await sleep(300)
  // feature: q-focus-park-recap: park a thought mid-round, then the recap on End
  const now = Date.now()
  await ev(`localStorage.setItem('ch.focusrun', JSON.stringify({ config: { focus: 25, brk: 5, taskId: 't2', label: 'Call the dentist', sound: 'none', block: false }, phase: 'focus', round: 1, endAt: ${now} + 22 * 60000, pausedLeft: null, startedAt: ${now} - 3 * 60000, saved: ${now} })); location.reload()`); await sleep(1800)
  const clickText = t => ev(`(() => { const b = [...document.querySelectorAll('.focus-run button')].find(b => b.textContent.includes(${JSON.stringify(t)})); b?.click(); return !!b })()`)
  if (!(await clickText('Park a thought'))) problems.push('park: button missing')
  await sleep(300)
  await ev(`(() => { const i = document.querySelector('.park-form input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'Email Sam about the quote'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await clickText('Park'); await sleep(400)
  await clickText('Park a thought'); await sleep(200)
  await shot('focus-park')
  await ev(`document.querySelector('.park-form input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await clickText('Done'); await sleep(500)
  const recapText = await ev(`document.querySelector('.recap')?.textContent || ''`)
  if (!recapText.includes('Email Sam about the quote') || !recapText.includes('3m focused')) problems.push(`park: recap wrong ${recapText}`)
  await shot('focus-recap')
  await clickText('Close'); await sleep(400)
  // feature: q-habits-week: 16 habits in the week table; a past day ticks with Undo; auto habits explain; no habits shows the empty state
  const wk = { onboarded: true, name: 'Sam', theme, habitView: 'week' }
  await ev(`localStorage.setItem('ch.settings', ${JSON.stringify(JSON.stringify(wk))}); localStorage.setItem('ch.habits', ${JSON.stringify(JSON.stringify(WEEK_HABITS))}); location.reload()`); await sleep(1800)
  await tab('Habits'); await sleep(500)
  // "under 1000px tall" is measured on the table (.hw): the full-page PNG also holds the page header and the Idea card
  const size = await ev(`({ rows: document.querySelectorAll('.hw-row').length, w: document.documentElement.scrollWidth, h: document.querySelector('.hw')?.offsetHeight, tall: Math.max(...[...document.querySelectorAll('.hw-row')].map(r => r.getBoundingClientRect().height)), name: document.querySelector('.hw-name')?.offsetWidth })`)
  if (size.rows !== 16 || size.w > 390 || size.h > 16 * 40 + 4 * 30 || size.tall > 44 || size.name < 120) problems.push(`week: layout ${JSON.stringify(size)}`)
  await shot('habits-week')
  const habitsNow = () => ev(`localStorage.getItem('ch.habits')`)
  const wBefore = await habitsNow()
  await ev(`document.querySelector('.hw-cell[aria-label^="Read, "]')?.parentElement.children[5].click()`); await sleep(400)
  const wToast = await ev(`[...document.querySelectorAll('.toast-pill')].map(x => x.textContent).join('|')`)
  if (!/Read · \w{3} done/.test(wToast) || (await habitsNow()) === wBefore) problems.push(`week: tick failed ${wToast}`)
  await ev(`[...document.querySelectorAll('.toast-action')].find(b => b.textContent === 'Undo')?.click()`); await sleep(400)
  if ((await habitsNow()) !== wBefore) problems.push('week: Undo did not restore the habit')
  await ev(`document.querySelector('.hw-cell[aria-label^="Meditate, today"]')?.click()`); await sleep(400)
  if (!(await ev(`[...document.querySelectorAll('.toast-pill')].some(x => x.textContent.includes('Meditate is tracked automatically'))`))) problems.push('week: auto habit tap did not explain')
  await ev(`localStorage.setItem('ch.habits', '[]'); location.reload()`); await sleep(1800)
  await tab('Habits'); await sleep(500)
  if (!(await ev(`[...document.querySelectorAll('.empty button')].some(b => b.textContent.includes('Add habit'))`))) problems.push('week: empty state missing')
  await shot('habits-week-empty')
  // feature: q-habit-words: one line fills the sheet; chips show what was read
  await ev(`document.querySelector('.fab[aria-label="Add habit"]')?.click()`); await sleep(500)
  await ev(`(() => { const i = document.querySelector('input[aria-label="New habit"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'Gym mon wed fri 7am'); i.dispatchEvent(new Event('input', { bubbles: true })) })()`); await sleep(400)
  const hChips = await ev(`[...document.querySelectorAll('.qa-chip')].map(c => c.textContent).join('|')`)
  if (!/Mon/.test(hChips) || !/7:00/.test(hChips)) problems.push(`habit sheet: chips ${hChips}`)
  await shot('habit-new')
  // feature: i18n: the test-only « » language reaches the screens (Settings.lang switch, no English left in wrapped text)
  await ev(`localStorage.setItem('ch.settings', ${JSON.stringify(JSON.stringify({ onboarded: true, name: 'Sam', theme, lang: '_pseudo' }))}); location.reload()`); await sleep(1800)
  const pseudo = await ev(`document.body.innerText.includes('«Habits»') || document.body.innerText.includes('«Today»') || document.querySelectorAll('.tabbar button')[1]?.textContent.includes('«')`)
  if (!pseudo) problems.push('i18n: pseudo language did not reach the tab bar')
  await shot('today-pseudo')
  await ev(`localStorage.setItem('ch.settings', ${JSON.stringify(JSON.stringify({ onboarded: true, name: 'Sam', theme }))}); location.reload()`); await sleep(1500)
  // feature: i18n: a real language (Japanese): the tab bar and the Settings language picker
  const ja = JSON.parse(readFileSync('src/locales/ja.json', 'utf8'))
  await ev(`localStorage.setItem('ch.settings', ${JSON.stringify(JSON.stringify({ onboarded: true, name: 'Sam', theme, lang: 'ja' }))}); location.reload()`); await sleep(1800)
  const jaTabs = await ev(`[...document.querySelectorAll('.tabbar button')].map(b => b.textContent).join('|')`)
  if (!jaTabs.includes(ja.Today) || !jaTabs.includes(ja.Habits)) problems.push(`i18n: Japanese tab bar is "${jaTabs}"`)
  await ev(`document.querySelector('[aria-label="${ja.Settings}"]')?.click()`); await sleep(600)
  const langChips = await ev(`[...document.querySelectorAll('.chip, .chips button')].map(b => b.textContent).filter(t => /日本語|English|Español|Français|Deutsch|Português|中文|한국어/.test(t)).join('|')`)
  if (!langChips.includes('日本語') || !langChips.includes('English') || !langChips.includes('Deutsch')) problems.push(`i18n: language picker shows "${langChips}"`)
  await ev(`[...document.querySelectorAll('.sheet *')].find(e => e.textContent.trim() === '日本語' && e.children.length === 0)?.scrollIntoView({ block: 'center' })`); await sleep(300)
  await shot('settings-ja')
  await ev(`localStorage.setItem('ch.settings', ${JSON.stringify(JSON.stringify({ onboarded: true, name: 'Sam', theme }))}); location.reload()`); await sleep(1500)
  ws.close(); chrome.kill()
  return problems
}

let failed = false
try {
  for (let i = 0; i < 40; i++) { if (await fetch(BASE).then(r => r.ok).catch(() => false)) break; await sleep(250) }
  for (const theme of ['dark', 'light']) {
    const problems = await run(theme)
    console.log(`screens (${theme}): ${problems.length ? problems.length + ' problem(s)' : 'ok'}`)
    problems.forEach(p => console.log('  ' + p))
    if (problems.length) failed = true
  }
  console.log(`screenshots in ${OUT}/`)
} catch (e) { console.error('screens:', e); failed = true }
done(failed ? 1 : 0)
