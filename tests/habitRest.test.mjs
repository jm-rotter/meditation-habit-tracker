import { pickTopHabit, canRest, pausedLabel } from '../src/habitRest.js'
import assert from 'node:assert/strict'
let n = 0
const t = (name, fn) => { fn(); n++; console.log('ok -', name) }
const K = '2026-12-02' // Wednesday

t('pickTopHabit: empty list is null', () => assert.equal(pickTopHabit([]), null))
t('pickTopHabit: all-zero rates is null', () => assert.equal(pickTopHabit([{ id: 'a', rate: 0 }, { id: 'b', rate: 0 }]), null))
t('pickTopHabit: highest rate wins', () => assert.equal(pickTopHabit([{ id: 'a', rate: 0.5 }, { id: 'b', rate: 0.8 }]).id, 'b'))
t('pickTopHabit: tie keeps the first', () => assert.equal(pickTopHabit([{ id: 'a', rate: 0.5 }, { id: 'b', rate: 0.5 }]).id, 'a'))
t('pickTopHabit: ignores null/missing', () => assert.equal(pickTopHabit([null, { id: 'a' }, { id: 'b', rate: 0.2 }]).id, 'b'))
t('canRest: due and not done', () => assert.equal(canRest({}, K, { due: true, done: false }), true))
t('canRest: not due (unscheduled or weekly target met)', () => assert.equal(canRest({}, K, { due: false, done: false }), false))
t('canRest: already done', () => assert.equal(canRest({}, K, { due: true, done: true }), false))
t('canRest: rested day can be undone', () => assert.equal(canRest({ skip: { [K]: true } }, K, { due: false, done: false }), true))
t('canRest: paused day stays visible (shows Paused)', () => assert.equal(canRest({ pausedFrom: '2026-12-01', pausedUntil: '2026-12-07' }, K, { due: false, done: false }), true))
t('pausedLabel: names the weekday', () => assert.equal(pausedLabel({ pausedFrom: '2026-12-01', pausedUntil: '2026-12-07' }, K), 'Paused until Mon'))
t('pausedLabel: null when not paused', () => assert.equal(pausedLabel({ pausedUntil: '2026-12-01' }, K), null))
console.log(n, 'passed')
