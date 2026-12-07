import { toAgendaItems } from '../src/calendar.js'

const TODAY = '2026-12-06'
const at = (hm, k = TODAY) => { const [y, m, d] = k.split('-').map(Number); const [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime() }
const utc = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }
let pass = 0, fail = 0
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g === w) pass++
  else { fail++; console.log(`FAIL ${name}\n   got  ${g}\n   want ${w}`) }
}

const ev = (id, title, start, end, extra = {}) => ({ id, title, start, end, allDay: false, ...extra })
const meet = toAgendaItems([ev(7, 'Standup', at('10:00'), at('11:00'), { color: '#3366CC' })], TODAY)
eq('timed event', meet, [{ kind: 'event', id: 'e-7', title: 'Standup', start: at('10:00'), end: at('11:00'), allDay: false, color: '#3366CC' }])
eq('empty / junk input', [toAgendaItems(), toAgendaItems(null, TODAY), toAgendaItems([null, {}, { start: 'x', end: 1 }], TODAY)], [[], [], []])
eq('other days dropped', toAgendaItems([ev(1, 'Y', at('10:00', '2026-12-05'), at('11:00', '2026-12-05')), ev(2, 'T', at('10:00', '2026-12-07'), at('11:00', '2026-12-07'))], TODAY), [])
eq('clipped to today', toAgendaItems([ev(1, 'Late', at('22:00', '2026-12-05'), at('02:00'))], TODAY).map(e => [e.start, e.end]), [[at('00:00'), at('02:00')]])
eq('ends at midnight is not today', toAgendaItems([ev(1, 'Y', at('22:00', '2026-12-05'), at('00:00'))], TODAY), [])
eq('blank title', toAgendaItems([ev(1, '  ', at('10:00'), at('11:00'))], TODAY)[0].title, 'Busy')
eq('zero-length gets 15 min', toAgendaItems([ev(1, 'Pay rent', at('09:00'), at('09:00'))], TODAY).map(e => e.end - e.start), [15 * 60000])
eq('bad color dropped', toAgendaItems([ev(1, 'A', at('10:00'), at('11:00'), { color: 'red;x' })], TODAY)[0].color, undefined)
// all-day events come as UTC midnights; they belong to that calendar date in local time
const hol = toAgendaItems([{ id: 3, title: 'Holiday', start: utc(TODAY), end: utc('2026-12-07'), allDay: true }], TODAY)
eq('all-day today', hol.map(e => [e.allDay, e.start, e.end]), [[true, at('00:00'), at('00:00', '2026-12-07')]])
eq('all-day yesterday dropped', toAgendaItems([{ id: 3, title: 'H', start: utc('2026-12-05'), end: utc(TODAY), allDay: true }], TODAY), [])
eq('multi-day all-day', toAgendaItems([{ id: 4, title: 'Trip', start: utc('2026-12-04'), end: utc('2026-12-09'), allDay: true }], TODAY).map(e => e.allDay), [true])
eq('all-day with end <= start', toAgendaItems([{ id: 5, title: 'X', start: utc(TODAY), end: utc(TODAY), allDay: true }], TODAY).length, 1)
eq('timed event covering the whole day counts as all-day', toAgendaItems([ev(6, 'Conference', at('09:00', '2026-12-05'), at('18:00', '2026-12-07'))], TODAY).map(e => e.allDay), [true])
// order + duplicates + cap
const many = toAgendaItems([ev(2, 'B', at('12:00'), at('13:00')), ev(1, 'A', at('09:00'), at('09:30')), ev(1, 'A', at('09:00'), at('09:30')), { id: 9, title: 'Hol', start: utc(TODAY), end: utc('2026-12-07'), allDay: true }], TODAY)
eq('sorted, all-day first, deduped', many.map(e => e.id), ['e-9', 'e-1', 'e-2'])
eq('cap 100', toAgendaItems(Array.from({ length: 150 }, (_, i) => ev(i, 'x', at('10:00'), at('10:30'))), TODAY).length, 100)

console.log(`${fail ? 'FAILED ' + fail + ', ' : ''}${pass} passed`)
if (fail) process.exit(1)
