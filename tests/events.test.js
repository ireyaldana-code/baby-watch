'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/js/events.js');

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

test('un toque en evento puntual lo registra con la hora actual', () => {
  const clock = fakeClock(1000);
  const store = E.createStore(memoryBackend(), clock);
  const ev = store.tap('poop');
  assert.equal(ev.type, 'poop');
  assert.equal(ev.start, 1000);
  assert.equal(ev.end, null);
  assert.equal(store.list().length, 1);
});

test('los eventos de duración se inician y se paran con dos toques', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.tap('feed_left');
  assert.ok(store.isActive('feed_left'));
  assert.equal(store.list().length, 0);
  clock.advance(12 * 60000);
  const ev = store.tap('feed_left');
  assert.equal(ev.end - ev.start, 12 * 60000);
  assert.ok(!store.isActive('feed_left'));
  assert.equal(store.list().length, 1);
});

test('los datos persisten entre instancias (reinicio de la app)', () => {
  const backend = memoryBackend();
  const clock = fakeClock(5000);
  E.createStore(backend, clock).tap('bath');
  E.createStore(backend, clock).start('sleep');
  const again = E.createStore(backend, clock);
  assert.equal(again.lastOf('bath').start, 5000);
  assert.ok(again.isActive('sleep'));
});

test('undo elimina el último evento', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.tap('pee');
  clock.advance(1000);
  store.tap('poop');
  assert.equal(store.undo().type, 'poop');
  assert.equal(store.list().length, 1);
  assert.equal(store.list()[0].type, 'pee');
});

test('lastOfAny devuelve la toma más reciente de cualquier tipo', () => {
  const clock = fakeClock(0);
  const store = E.createStore(memoryBackend(), clock);
  store.tap('bottle');
  clock.advance(1000);
  store.tap('poop');
  assert.equal(store.lastOfAny(['feed_left', 'feed_right', 'bottle']).type, 'bottle');
});

test('datos corruptos no rompen la app', () => {
  const backend = memoryBackend({ [E.STORAGE_KEY]: '{no es json' });
  const store = E.createStore(backend);
  assert.deepEqual(store.list(), []);
  const s = E.normalize({ events: [{ type: 'desconocido', start: 1 }, { type: 'pee', start: 2 }] });
  assert.equal(s.events.length, 1);
});

test('tipo desconocido lanza error', () => {
  const store = E.createStore(memoryBackend());
  assert.throws(() => store.tap('nope'));
});

test('formatos de tiempo', () => {
  assert.equal(E.formatAgo(0, 30 * 1000), 'ahora');
  assert.equal(E.formatAgo(0, 5 * 60000), 'hace 5 min');
  assert.equal(E.formatAgo(0, 65 * 60000), 'hace 1 h 5 min');
  assert.equal(E.formatAgo(0, 120 * 60000), 'hace 2 h');
  assert.equal(E.formatDuration(65 * 1000), '01:05');
  assert.equal(E.formatDuration(3725 * 1000), '1:02:05');
});
