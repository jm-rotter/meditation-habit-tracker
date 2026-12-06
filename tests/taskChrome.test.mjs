import { chromeFlags, CHROME_MIN } from '../src/taskChrome.js'
let fail = 0
const t = (n, f) => { try { f() } catch (e) { fail++; console.log('FAIL', n, e.message) } }
const srt = v => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort()) : v)
const eq = (a, b) => { if (JSON.stringify(srt(a)) !== JSON.stringify(srt(b))) throw new Error(JSON.stringify(a) + ' != ' + JSON.stringify(b)) }
const mk = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, title: 'x', ...o }))
t('threshold is 20', () => eq(CHROME_MIN, 20))
t('0 tasks hides everything', () => eq(chromeFlags([]), { showLogbook: false, showTags: false, showSearch: false }))
t('missing input is safe', () => eq(chromeFlags(undefined).showTags, false))
t('19 plain tasks: no tags, no logbook even if done', () => eq(chromeFlags([...mk(18), { id: 'd', done: true }]), { showLogbook: false, showTags: false, showSearch: true }))
t('20 tasks show tags and search', () => { const f = chromeFlags(mk(20)); eq([f.showTags, f.showSearch, f.showLogbook], [true, true, false]) })
t('20 tasks with a done one show logbook', () => eq(chromeFlags([...mk(19), { id: 'd', done: true }]).showLogbook, true))
t('any tag reveals tags and logbook', () => eq(chromeFlags([{ id: '1', tags: ['work'] }, { id: '2', done: true }]), { showLogbook: true, showTags: true, showSearch: true }))
t('empty tags array is not a tag', () => eq(chromeFlags([{ id: '1', tags: [] }]).showTags, false))
t('recent done shows logbook under 20 tasks', () => eq(chromeFlags([{ id: 'd', done: true, doneAt: Date.now() - 864e5 }]).showLogbook, true))
t('old done stays hidden under 20 tasks', () => eq(chromeFlags([{ id: 'd', done: true, doneAt: Date.now() - 30 * 864e5 }]).showLogbook, false))
if (fail) process.exit(1); console.log('taskChrome ok')
