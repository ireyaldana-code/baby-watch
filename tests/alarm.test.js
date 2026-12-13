'use strict';
// Aviso "toca toma" 3 h después del inicio de la última toma.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/js/events.js');

const MIN = 60000;
const H3 = 180 * MIN;

function memoryBackend() {
  const data = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}
function fakeClock(start) { let t = start; const fn = () => t; fn.advance = (ms) => { t += ms; }; return fn; }

test('feedAlarmAt: 3 h tras el inicio de la toma más reciente (pecho o biberón)', () => {
  const clock = fakeClock(1000 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  assert.equal(store.feedAlarmAt(), null);
  store.tap('poop');
  assert.equal(store.feedAlarmAt(), null); // caca no es toma
  store.logPast('feed_left', { durationMin: 15, agoMin: 20 }); // empezó a los 980
  assert.equal(store.feedAlarmAt(), 980 * MIN + H3);
  clock.advance(60 * MIN);
  store.logPast('bottle', { amount: 90, agoMin: 0 });
  assert.equal(store.feedAlarmAt(), 1060 * MIN + H3);
});

test('feedAlarmAt cuenta un cronómetro en curso y vuelve atrás al deshacer', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.logPast('feed_left', { durationMin: 10, agoMin: 0 });
  clock.advance(100 * MIN);
  store.start('feed_right');
  assert.equal(store.feedAlarmAt(), 100 * MIN + H3);
  store.cancel('feed_right');
  assert.equal(store.feedAlarmAt(), H3);
  store.undo();
  assert.equal(store.feedAlarmAt(), null);
});

test('una toma registrada a posteriori usa su hora de inicio, no la de guardado', () => {
  const clock = fakeClock(500 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  store.logPast('feed_right', { durationMin: 20, agoMin: 45 });
  assert.equal(store.feedAlarmAt(), 455 * MIN + H3);
});

test('planAlarm: programa, reprograma, quita y no toca si no cambia', () => {
  const now = 1000 * MIN;
  assert.deepEqual(E.planAlarm(null, null, now), { removeId: null, add: null, rec: null });
  assert.deepEqual(E.planAlarm(null, now + H3, now), { removeId: null, add: now + H3, rec: { at: now + H3, id: null, acked: false } });
  const rec = { at: now + H3, id: '7', acked: false };
  assert.deepEqual(E.planAlarm(rec, now + H3, now), { removeId: null, add: null, rec: rec });
  assert.deepEqual(E.planAlarm(rec, now + H3 + MIN, now).removeId, '7');
  assert.equal(E.planAlarm(rec, now + H3 + MIN, now).add, now + H3 + MIN);
  // Toma antigua (ya pasaron las 3 h): se quita y no se programa nada.
  assert.deepEqual(E.planAlarm(rec, now - MIN, now), { removeId: '7', add: null, rec: null });
  assert.deepEqual(E.planAlarm(rec, null, now), { removeId: '7', add: null, rec: null });
});

test('alarmDue: suena a su hora, una vez reconocida no, y caduca a la hora', () => {
  const at = 1000 * MIN;
  assert.equal(E.alarmDue(null, at), false);
  assert.equal(E.alarmDue({ at, acked: false }, at - 1), false);
  assert.equal(E.alarmDue({ at, acked: false }, at), true);
  assert.equal(E.alarmDue({ at, acked: true }, at + MIN), false);
  assert.equal(E.alarmDue({ at, acked: false }, at + 59 * MIN), true);
  assert.equal(E.alarmDue({ at, acked: false }, at + 60 * MIN), false);
  assert.equal(E.alarmDue({ at: 0, acked: false }, 0), true); // timestamp 0 es válido
});
