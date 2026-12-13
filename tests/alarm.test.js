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

test('migra datos v2 literales: sin alarmMin se usa el aviso por defecto', () => {
  const v2 = JSON.stringify({ version: 2, active: { feed_left: 50 * MIN }, events: [
    { id: 'b', type: 'bottle', start: 10 * MIN, end: null, note: '', source: 'dial', amount: 90, unit: 'ml' }
  ] });
  const backend = memoryBackend();
  backend.setItem(E.STORAGE_KEY, v2);
  const store = E.createStore(backend, fakeClock(60 * MIN));
  assert.equal(store.lastOf('bottle').amount, 90);
  assert.equal(store.lastOf('bottle').alarmMin, undefined);
  assert.deepEqual(store.alarmSource(), { type: 'feed_left', start: 50 * MIN, id: null, alarmMin: null });
  assert.equal(store.feedAlarmAt(), 50 * MIN + H3);
  store.tap('pee');
  const saved = JSON.parse(backend.getItem(E.STORAGE_KEY));
  assert.equal(saved.version, 3);
  assert.deepEqual(saved.activeAlarm, {});
});

test('cada toma guarda su aviso; 0 lo desactiva y se puede cambiar después', () => {
  const clock = fakeClock(1000 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  store.logPast('bottle', { amount: 90, agoMin: 0, alarmMin: 150 });
  assert.equal(store.feedAlarmAt(), 1000 * MIN + 150 * MIN);
  const src = store.alarmSource();
  assert.equal(src.alarmMin, 150);
  assert.equal(store.setAlarmMin(src, 0), true);
  assert.equal(store.feedAlarmAt(), null);
  assert.equal(store.setAlarmMin(store.alarmSource(), 240), true);
  assert.equal(store.feedAlarmAt(), 1240 * MIN);
  assert.throws(() => store.logPast('bottle', { alarmMin: -1 }));
});

test('el cronómetro guarda el aviso elegido al empezar y lo pasa a la toma', () => {
  const clock = fakeClock(0);
  const backend = memoryBackend();
  const store = E.createStore(backend, clock);
  store.start('feed_left', { alarmMin: 120 });
  assert.equal(store.feedAlarmAt(), 120 * MIN);
  store.setAlarmMin(store.alarmSource(), 90); // cambiarlo con el cronómetro en marcha
  const again = E.createStore(backend, clock); // sobrevive a reabrir la app
  assert.equal(again.feedAlarmAt(), 90 * MIN);
  clock.advance(12 * MIN);
  const ev = again.stop('feed_left');
  assert.equal(ev.alarmMin, 90);
  assert.equal(again.feedAlarmAt(), 90 * MIN);
  again.start('feed_right', { alarmMin: 60 });
  again.cancel('feed_right');
  assert.deepEqual(JSON.parse(backend.getItem(E.STORAGE_KEY)).activeAlarm, {});
});

test('ajustes: 3 h por defecto en pecho y biberón, configurables por separado', () => {
  const backend = memoryBackend();
  assert.deepEqual(E.loadSettings(backend), { alarmMin: { breast: 180, bottle: 180 } });
  E.saveSettings(backend, { alarmMin: { breast: 150, bottle: 'x' } });
  const s = E.loadSettings(backend);
  assert.deepEqual(s, { alarmMin: { breast: 150, bottle: 180 } });
  assert.equal(E.defaultAlarmMin(s, 'feed_right'), 150);
  assert.equal(E.defaultAlarmMin(s, 'bottle'), 180);
  backend.setItem(E.SETTINGS_KEY, '{roto');
  assert.deepEqual(E.loadSettings(backend), { alarmMin: { breast: 180, bottle: 180 } });
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.logPast('feed_left', { durationMin: 10, agoMin: 0 }); // sin aviso propio
  assert.equal(store.feedAlarmAt(s), 150 * MIN);
});

test('pasos del aviso y su formato', () => {
  assert.equal(E.DIAL.alarm[0], 0);
  assert.equal(E.DIAL.alarm[1], 30);
  assert.equal(E.DIAL.alarm[E.DIAL.alarm.length - 1], 360);
  assert.ok(E.DIAL.alarm.indexOf(180) > 0);
  assert.equal(E.formatAlarm(0), 'Sin aviso');
  assert.equal(E.formatAlarm(45), '45 min');
  assert.equal(E.formatAlarm(180), '3 h');
  assert.equal(E.formatAlarm(150), '2 h 30');
  assert.equal(E.formatAlarm(195), '3 h 15');
});
