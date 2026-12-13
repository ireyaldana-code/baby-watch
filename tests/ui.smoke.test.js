'use strict';
// Prueba de humo de la UI con jsdom: carga index.html + scripts y simula toques, bisel y botón atrás.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..', 'app');

function boot(saved) {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8')
    .replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  if (saved) { w.localStorage.setItem('bebelog.v1', saved); }
  w.eval(fs.readFileSync(path.join(APP, 'js/events.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(APP, 'js/app.js'), 'utf8'));
  w.dispatchEvent(new w.Event('load'));
  const d = w.document;
  return {
    w,
    d,
    $: (id) => d.getElementById(id),
    visible: (id) => d.getElementById(id).style.display === 'block',
    rotate: (dir, times) => {
      for (let i = 0; i < (times || 1); i++) {
        d.dispatchEvent(new w.CustomEvent('rotarydetent', { detail: { direction: dir } }));
      }
    },
    back: () => { const b = new w.Event('tizenhwkey'); b.keyName = 'back'; w.dispatchEvent(b); },
    saved: () => JSON.parse(w.localStorage.getItem('bebelog.v1') || '{"events":[]}'),
    close: () => w.close()
  };
}

test('inicio pinta las 8 acciones con los pechos arriba y sin datos', () => {
  const u = boot();
  const btns = u.d.querySelectorAll('.ev-btn');
  assert.equal(btns.length, 8);
  assert.deepEqual([...btns].map((b) => b.getAttribute('data-type')),
    ['feed_left', 'feed_right', 'bottle', 'pee', 'poop', 'bath', 'medicine', 'log']);
  assert.ok(parseFloat(btns[0].style.top) < 60 && parseFloat(btns[1].style.top) < 60);
  assert.ok(parseFloat(btns[0].style.left) < parseFloat(btns[1].style.left));
  assert.equal(u.$('center-main').textContent, 'Sin datos');
  u.close();
});

test('el bisel mueve la selección y el centro abre la acción marcada', () => {
  const u = boot();
  assert.match(u.$('center-chip').textContent, /Pecho izq/);
  u.rotate('CW', 2);
  assert.match(u.$('center-chip').textContent, /Biberón/);
  u.rotate('CCW', 3);
  assert.match(u.$('center-chip').textContent, /Registro/);
  u.$('center').click();
  assert.ok(u.visible('log'));
  u.close();
});

test('pecho: duración con el bisel, «¿cuándo empezó?», guardar y deshacer', () => {
  const u = boot();
  u.d.querySelector('[data-type=feed_left]').click();
  assert.ok(u.visible('dial'));
  assert.equal(u.$('dial-question').textContent, '¿Cuánto rato?');
  assert.match(u.$('dial-big').textContent, /^10min$/); // valor por defecto
  u.rotate('CW', 4);
  assert.match(u.$('dial-big').textContent, /^14min$/);
  u.$('dial-cta').click();
  assert.equal(u.$('dial-question').textContent, '¿Cuándo empezó?');
  assert.match(u.$('dial-big').textContent, /^14min$/); // empezó al menos hace 14 min
  u.back(); // atrás vuelve al paso anterior
  assert.equal(u.$('dial-question').textContent, '¿Cuánto rato?');
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  assert.equal(u.$('dial-question').textContent, '¿Aviso en?');
  assert.match(u.$('dial-big').textContent, /^3:00h$/); // 3 h por defecto
  assert.match(u.$('dial-sub').textContent, /^sonará a las \d\d:\d\d$/);
  assert.equal(u.$('dial-cta').textContent, 'Guardar');
  u.$('dial-cta').click(); // Guardar
  assert.ok(u.visible('home'));
  const ev = u.saved().events[0];
  assert.equal(ev.type, 'feed_left');
  assert.equal(ev.end - ev.start, 14 * 60000);
  assert.equal(ev.source, 'dial');
  assert.equal(ev.alarmMin, 180);
  assert.equal(u.$('center-main').textContent, 'Izquierdo');
  assert.match(u.$('center-detail').textContent, /14 min · toca Der\./);
  assert.match(u.$('toast-text').textContent, /Pecho izq\. · 14 min/);
  u.$('toast-undo').click();
  assert.equal(u.saved().events.length, 0);
  assert.equal(u.$('center-main').textContent, 'Sin datos');
  u.close();
});

test('biberón guarda ml y medicina guarda el nombre', () => {
  const u = boot();
  u.d.querySelector('[data-type=bottle]').click();
  assert.match(u.$('dial-big').textContent, /^90ml$/);
  u.rotate('CW', 3);
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  assert.equal(u.$('dial-question').textContent, '¿Aviso en?'); // el biberón también avisa
  u.$('dial-cta').click();
  u.d.querySelector('[data-type=medicine]').click();
  u.rotate('CW', 2);
  assert.equal(u.$('dial-big').textContent, 'Vitamina D');
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  const evs = u.saved().events;
  const bottle = evs.find((e) => e.type === 'bottle');
  const med = evs.find((e) => e.type === 'medicine');
  assert.equal(bottle.amount, 120);
  assert.equal(bottle.unit, 'ml');
  assert.equal(bottle.alarmMin, 180);
  assert.equal(med.alarmMin, undefined); // la medicina no lleva aviso
  assert.equal(med.med, 'Vitamina D');
  u.close();
});

test('caca y pis se guardan con un solo toque', () => {
  const u = boot();
  u.d.querySelector('[data-type=poop]').click();
  u.d.querySelector('[data-type=pee]').click();
  assert.ok(u.visible('home'));
  assert.deepEqual(u.saved().events.map((e) => e.type).sort(), ['pee', 'poop']);
  assert.match(u.$('toast-text').textContent, /Pis/);
  u.close();
});

test('cronómetro: sigue al volver al inicio y se para desde el centro', () => {
  const u = boot();
  u.d.querySelector('[data-type=feed_right]').click();
  u.$('dial-chrono').click();
  assert.equal(u.$('dial-question').textContent, '¿Aviso en?'); // pregunta el aviso antes de empezar
  u.rotate('CCW', 2); // 2 h 30
  assert.equal(u.$('dial-cta').textContent, 'Empezar');
  u.$('dial-cta').click();
  assert.ok(u.visible('chrono'));
  assert.equal(u.saved().activeAlarm.feed_right, 150);
  u.back();
  assert.ok(u.visible('home'));
  assert.equal(u.$('center-title').textContent, 'EN CURSO');
  u.$('center').click();
  assert.ok(u.visible('chrono'));
  u.$('chrono-stop').click();
  assert.ok(u.visible('home'));
  const ev = u.saved().events[0];
  assert.equal(ev.type, 'feed_right');
  assert.equal(ev.source, 'timer');
  assert.equal(ev.alarmMin, 150);
  u.close();
});

test('un cronómetro en curso sobrevive a reabrir la app y se puede cancelar', () => {
  const saved = JSON.stringify({ version: 2, events: [], active: { feed_left: Date.now() - 5 * 60000 } });
  const u = boot(saved);
  assert.equal(u.$('center-title').textContent, 'EN CURSO');
  u.$('center').click();
  assert.match(u.$('chrono-time').textContent, /^0[45]:/);
  u.$('chrono-cancel').click();
  assert.ok(u.visible('home'));
  assert.deepEqual(u.saved().active, {});
  assert.equal(u.saved().events.length, 0);
  u.close();
});

test('registro: agrupa por día, el bisel recorre filas y se borra con confirmación', () => {
  const now = Date.now();
  const saved = JSON.stringify({
    version: 2,
    active: {},
    events: [
      { id: 'a', type: 'pee', start: now - 60000, end: null, note: '' },
      { id: 'b', type: 'bottle', start: now - 120000, end: null, note: '', amount: 60, unit: 'ml' },
      { id: 'c', type: 'feed_left', start: now - 2 * 86400000, end: now - 2 * 86400000 + 600000, note: '' }
    ]
  });
  const u = boot(saved);
  u.d.querySelector('[data-type=log]').click();
  assert.ok(u.visible('log'));
  assert.equal(u.d.querySelectorAll('.log-row').length, 4); // fila del aviso + 3 eventos
  assert.match(u.d.querySelector('.alarm-row').textContent, /Aviso/);
  assert.ok(u.d.querySelectorAll('.log-day').length >= 2);
  assert.match(u.$('log-summary').textContent, /Hoy: 1 tomas · 0 cacas · 1 pis/);
  u.rotate('CW', 2);
  const sel = u.d.querySelector('.log-row.sel');
  assert.match(sel.textContent, /Biberón.*60 ml/);
  sel.click(); // tocar la fila marcada pide confirmación
  assert.ok(u.visible('log-confirm'));
  u.rotate('CW'); // el bisel no mueve la lista mientras se confirma
  u.$('log-delete').click();
  assert.deepEqual(u.saved().events.map((e) => e.id), ['a', 'c']);
  assert.equal(u.d.querySelectorAll('.log-row').length, 3);
  u.back();
  assert.ok(u.visible('home'));
  u.close();
});

test('aviso «toca toma»: se programa 3 h tras el inicio y sale al llegar la hora', () => {
  const u = boot();
  u.d.querySelector('[data-type=feed_left]').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click(); // 10 min, empezó hace 10 min, aviso 3 h
  const ev = u.saved().events[0];
  const rec = JSON.parse(u.w.localStorage.getItem('bebelog.alarm'));
  assert.equal(rec.at, ev.start + 3 * 3600000);
  assert.equal(rec.acked, false);
  u.$('toast-undo').click(); // deshacer quita también la alarma
  assert.equal(u.w.localStorage.getItem('bebelog.alarm'), null);
  u.close();
});

test('aviso «toca toma»: al abrir la app a su hora se muestra y «Vale» lo apaga', () => {
  const now = Date.now();
  const start = now - 3 * 3600000 - 60000; // empezó hace 3 h y 1 min
  const saved = JSON.stringify({ version: 2, active: {}, events: [
    { id: 'x', type: 'feed_right', start, end: start + 15 * 60000, note: '' }
  ] });
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  w.localStorage.setItem('bebelog.v1', saved);
  w.localStorage.setItem('bebelog.alarm', JSON.stringify({ at: start + 3 * 3600000, id: '1', acked: false }));
  w.eval(fs.readFileSync(path.join(APP, 'js/events.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(APP, 'js/app.js'), 'utf8'));
  w.dispatchEvent(new w.Event('load'));
  const d = w.document;
  assert.equal(d.getElementById('alarm').style.display, 'block');
  assert.match(d.getElementById('alarm-side').textContent, /Toca izquierdo/);
  d.getElementById('alarm-ok').click();
  assert.equal(d.getElementById('home').style.display, 'block');
  assert.equal(JSON.parse(w.localStorage.getItem('bebelog.alarm')).acked, true);
  w.close();
});

test('el aviso se cambia desde la primera fila del registro y se recuerda como valor por defecto', () => {
  const u = boot();
  u.d.querySelector('[data-type=bottle]').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click(); // biberón, aviso 3 h
  const start = u.saved().events[0].start;
  u.d.querySelector('[data-type=log]').click();
  const row = u.d.querySelector('.alarm-row');
  assert.ok(row.className.indexOf('sel') !== -1);
  assert.match(row.textContent, /3 h tras la toma/);
  row.click(); // marcada: abre el dial del aviso
  assert.ok(u.visible('dial'));
  assert.equal(u.$('dial-question').textContent, '¿Aviso en?');
  u.rotate('CW', 2); // 3 h 30
  u.$('dial-cta').click();
  assert.ok(u.visible('home'));
  assert.equal(u.saved().events[0].alarmMin, 210);
  assert.equal(JSON.parse(u.w.localStorage.getItem('bebelog.alarm')).at, start + 210 * 60000);
  // Desactivarlo del todo
  u.d.querySelector('[data-type=log]').click();
  u.d.querySelector('.alarm-row').click();
  u.rotate('CCW', 50);
  assert.equal(u.$('dial-big').textContent, 'Sin aviso');
  u.$('dial-cta').click();
  assert.equal(u.w.localStorage.getItem('bebelog.alarm'), null);
  // El siguiente biberón propone lo último elegido al registrar (3 h), no lo editado
  u.d.querySelector('[data-type=bottle]').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  u.rotate('CCW', 4); // 2 h
  u.$('dial-cta').click();
  u.d.querySelector('[data-type=bottle]').click();
  u.$('dial-cta').click();
  u.$('dial-cta').click();
  assert.match(u.$('dial-big').textContent, /^2:00h$/); // recuerda el último aviso del biberón
  u.close();
});

test('repetir el pecho de la última toma pide confirmación y deja cambiar de lado', () => {
  const now = Date.now();
  const saved = JSON.stringify({ version: 3, active: {}, activeAlarm: {}, events: [
    { id: 'r', type: 'feed_right', start: now - 80 * 60000, end: now - 66 * 60000, note: '' }
  ] });
  const u = boot(saved);
  // El otro pecho no pregunta
  u.d.querySelector('[data-type=feed_left]').click();
  assert.ok(u.visible('dial'));
  u.back();
  // El mismo pecho sí
  u.d.querySelector('[data-type=feed_right]').click();
  assert.ok(u.visible('side'));
  assert.equal(u.$('side-title').textContent, '¿Otra vez el derecho?');
  assert.match(u.$('side-text').textContent, /La última toma fue el derecho, hace 1 h 20 min/);
  u.back(); // atrás cancela
  assert.ok(u.visible('home'));
  u.d.querySelector('[data-type=feed_right]').click();
  u.$('side-yes').click();
  assert.ok(u.visible('dial'));
  assert.match(u.$('dial-head').textContent, /Pecho der\./);
  u.back();
  u.back();
  // Desde el centro, con el derecho marcado, también pregunta; «Cambiar» abre el izquierdo
  assert.match(u.$('center-chip').textContent, /Pecho der/);
  u.$('center').click();
  assert.ok(u.visible('side'));
  u.$('side-switch').click();
  assert.ok(u.visible('dial'));
  assert.match(u.$('dial-head').textContent, /Pecho izq\./);
  u.back();
  assert.match(u.$('center-chip').textContent, /Pecho izq/); // la selección pasa al lado elegido
  u.close();
});
