'use strict';
// Fase 1: modelo de datos v2 (registro a posteriori con el dial, cantidades, resumen).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/js/events.js');

const MIN = 60000;

function memoryBackend(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    raw: data
  };
}

function fakeClock(start) {
  let t = start;
  const fn = () => t;
  fn.advance = (ms) => { t += ms; };
  return fn;
}

test('el esquema actual es la versión 3', () => {
  assert.equal(E.SCHEMA_VERSION, 3);
  assert.equal(E.STORAGE_KEY, 'bebelog.v1'); // la clave no cambia nunca
});

test('migra datos v1 literales sin perder nada', () => {
  const v1 = JSON.stringify({
    version: 1,
    events: [
      { id: 'e100-1', type: 'feed_left', start: 0, end: 12 * MIN, note: '' },
      { id: 'e200-2', type: 'sleep', start: 30 * MIN, end: 90 * MIN, note: 'siesta' },
      { id: 'e300-3', type: 'poop', start: 100 * MIN, end: null, note: '' }
    ],
    active: { feed_right: 120 * MIN }
  });
  const backend = memoryBackend({ [E.STORAGE_KEY]: v1 });
  const store = E.createStore(backend, fakeClock(200 * MIN));
  const list = store.list();
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((e) => e.id), ['e300-3', 'e200-2', 'e100-1']);
  assert.equal(list[2].start, 0); // timestamp 0 es válido
  assert.equal(list[2].end, 12 * MIN);
  assert.equal(list[1].note, 'siesta'); // el sueño antiguo se conserva
  assert.equal(store.activeSince('feed_right'), 120 * MIN);
  store.tap('pee'); // al guardar se escribe ya con la versión actual
  assert.equal(JSON.parse(backend.raw[E.STORAGE_KEY]).version, 3);
});

test('normalize es idempotente y nunca lanza', () => {
  const raw = { version: 2, events: [{ id: 'a', type: 'bottle', start: 5, end: null, note: '', amount: 90, unit: 'ml' }], active: {} };
  const once = E.normalize(raw);
  assert.deepEqual(E.normalize(JSON.parse(JSON.stringify(once))), once);
  for (const bad of [null, 42, 'x', [], { events: 'no' }, { events: [null, 1, { type: 'pee' }] }, { active: 3 }]) {
    assert.doesNotThrow(() => E.normalize(bad));
  }
  const s = E.normalize({ events: [{ type: 'bottle', start: 1, amount: 'mucho', unit: 7, med: 3 }] });
  assert.equal(s.events.length, 1);
  assert.equal(s.events[0].amount, undefined);
  assert.equal(s.events[0].unit, undefined);
  assert.equal(s.events[0].med, undefined);
});

test('logPast registra una toma de pecho con duración y hora de inicio', () => {
  const clock = fakeClock(1000 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  const ev = store.logPast('feed_left', { durationMin: 14, agoMin: 30 });
  assert.equal(ev.start, 970 * MIN);
  assert.equal(ev.end, 984 * MIN);
  assert.equal(ev.source, 'dial');
  assert.equal(store.list()[0].id, ev.id);
});

test('logPast guarda ml del biberón y nombre de la medicina', () => {
  const clock = fakeClock(500 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  const b = store.logPast('bottle', { amount: 90, agoMin: 0 });
  assert.equal(b.amount, 90);
  assert.equal(b.unit, 'ml');
  assert.equal(b.start, 500 * MIN);
  assert.equal(b.end, null);
  const m = store.logPast('medicine', { med: 'Vitamina D', agoMin: 5 });
  assert.equal(m.med, 'Vitamina D');
  assert.equal(m.start, 495 * MIN);
  const again = E.createStore(memoryBackend({ [E.STORAGE_KEY]: store.exportJSON() }), clock);
  assert.equal(again.lastOf('bottle').amount, 90);
  assert.equal(again.lastOf('medicine').med, 'Vitamina D');
});

test('logPast valida tipo y valores', () => {
  const store = E.createStore(memoryBackend(), fakeClock(0));
  assert.throws(() => store.logPast('nope', {}));
  assert.throws(() => store.logPast('feed_left', { durationMin: -1 }));
  assert.throws(() => store.logPast('pee', { agoMin: -5 }));
});

test('un registro a posteriori se ordena por hora y deshacer quita ese y no otro', () => {
  const clock = fakeClock(100 * MIN);
  const store = E.createStore(memoryBackend(), clock);
  store.tap('pee'); // a los 100 min
  const late = store.logPast('feed_right', { durationMin: 10, agoMin: 60 }); // empezó a los 40
  assert.equal(store.list()[0].type, 'pee');
  assert.equal(store.list()[1].id, late.id);
  assert.equal(store.undo().id, late.id);
  assert.equal(store.list().length, 1);
  assert.equal(store.list()[0].type, 'pee');
});

test('cronómetro guarda source "timer" y un toque simple "tap"', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.start('feed_left');
  clock.advance(7 * MIN);
  assert.equal(store.stop('feed_left').source, 'timer');
  assert.equal(store.tap('poop').source, 'tap');
});

test('lastFeed y suggestedSide: alterna el pecho e ignora el biberón', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  assert.equal(store.lastFeed(), null);
  assert.equal(store.suggestedSide(), null);
  store.logPast('feed_left', { durationMin: 12, agoMin: 0 });
  clock.advance(60 * MIN);
  store.logPast('bottle', { amount: 60, agoMin: 0 });
  assert.equal(store.lastFeed().type, 'feed_left');
  assert.equal(store.suggestedSide(), 'feed_right');
  clock.advance(60 * MIN);
  store.logPast('feed_right', { durationMin: 10, agoMin: 0 });
  assert.equal(store.suggestedSide(), 'feed_left');
});

test('daySummary cuenta lo de hoy desde la medianoche local', () => {
  const midnight = new Date(2026, 11, 13, 0, 0, 0, 0).getTime();
  const clock = fakeClock(midnight + 10 * 60 * MIN); // 10:00
  const store = E.createStore(memoryBackend(), clock);
  store.logPast('feed_left', { durationMin: 15, agoMin: 11 * 60 }); // ayer
  store.logPast('feed_left', { durationMin: 12, agoMin: 120 });
  store.logPast('feed_right', { durationMin: 8, agoMin: 60 });
  store.logPast('bottle', { amount: 90, agoMin: 30 });
  store.tap('poop');
  store.tap('pee');
  store.tap('pee');
  const s = store.daySummary();
  assert.deepEqual(s, { feeds: 3, breastMin: 20, bottleMl: 90, poop: 1, pee: 2 });
});

test('pasos del dial: 1 min hasta 1 h y luego 5 min; se para en los extremos', () => {
  const d = E.DIAL.duration;
  assert.equal(d[0], 1);
  assert.equal(d[59], 60);
  assert.equal(d[60], 65);
  assert.equal(d[d.length - 1], 180);
  assert.deepEqual(E.DIAL.amount.slice(0, 3), [10, 20, 30]);
  assert.equal(E.DIAL.amount[E.DIAL.amount.length - 1], 300);
  assert.equal(E.DIAL.ago[0], 0);
  assert.equal(E.dialMove(d, 0, -1), 0);
  assert.equal(E.dialMove(d, 0, 1), 1);
  assert.equal(E.dialMove(d, d.length - 1, 1), d.length - 1);
  assert.equal(E.dialIndexOf(d, 14), 13);
  assert.equal(E.dialIndexOf(E.DIAL.ago, 14), 14);
  assert.equal(E.dialIndexOf(E.DIAL.ago, 17), E.DIAL.ago.indexOf(20)); // el siguiente paso disponible
  assert.equal(E.dialIndexOf(E.DIAL.ago, 99999), E.DIAL.ago.length - 1);
});

test('se guardan como máximo 2000 eventos, los más recientes', () => {
  const clock = fakeClock(0);
  const backend = memoryBackend();
  const store = E.createStore(backend, clock);
  for (let i = 0; i < 2005; i++) { clock.advance(MIN); store.tap('pee'); }
  const saved = JSON.parse(backend.raw[E.STORAGE_KEY]);
  assert.equal(saved.events.length, 2000);
  assert.equal(saved.events[0].start, 2005 * MIN);
});

test('cancel descarta un cronómetro sin guardar y runningType lo detecta', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  assert.equal(store.runningType(E.FEED_SIDES), null);
  store.start('feed_right');
  assert.equal(store.runningType(E.FEED_SIDES), 'feed_right');
  assert.equal(store.cancel('feed_right'), true);
  assert.equal(store.isActive('feed_right'), false);
  assert.equal(store.list().length, 0);
  assert.equal(store.cancel('feed_right'), false);
});

test('formatDetail y dayLabel', () => {
  assert.equal(E.formatDetail({ start: 0, end: 14 * MIN }), '14 min');
  assert.equal(E.formatDetail({ start: 0, end: null, amount: 90, unit: 'ml' }), '90 ml');
  assert.equal(E.formatDetail({ start: 0, end: null, med: 'Vitamina D' }), 'Vitamina D');
  assert.equal(E.formatDetail({ start: 0, end: null }), '');
  const now = new Date(2026, 11, 13, 10, 0).getTime();
  assert.equal(E.dayLabel(new Date(2026, 11, 13, 0, 0).getTime(), now), 'HOY');
  assert.equal(E.dayLabel(new Date(2026, 11, 12, 23, 59).getTime(), now), 'AYER');
  assert.equal(E.dayLabel(new Date(2026, 11, 11, 8, 0).getTime(), now), '11/12');
  assert.equal(E.dayLabel(new Date(2026, 0, 1, 8, 0).getTime(), new Date(2026, 0, 2, 9, 0).getTime()), 'AYER');
});

test('isSameSideAsLast: avisa solo si se repite el pecho de la última toma', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  assert.equal(store.isSameSideAsLast('feed_right'), false); // sin tomas
  store.logPast('feed_right', { durationMin: 10, agoMin: 0 });
  clock.advance(MIN);
  store.logPast('bottle', { amount: 60, agoMin: 0 }); // el biberón no cuenta para el lado
  assert.equal(store.isSameSideAsLast('feed_right'), true);
  assert.equal(store.isSameSideAsLast('feed_left'), false);
  assert.equal(store.isSameSideAsLast('bottle'), false);
});
