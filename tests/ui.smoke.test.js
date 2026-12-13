'use strict';
// Prueba de humo de la UI con jsdom: carga index.html + scripts y simula toques, bisel y botón atrás.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const APP = path.join(__dirname, '..', 'app');

function boot() {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8')
    .replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/' });
  const w = dom.window;
  w.eval(fs.readFileSync(path.join(APP, 'js/events.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(APP, 'js/app.js'), 'utf8'));
  w.dispatchEvent(new w.Event('load'));
  return { w, d: w.document, close: () => w.close() };
}

test('home pinta los 8 botones del anillo', () => {
  const { d, close } = boot();
  assert.equal(d.querySelectorAll('.ev-btn').length, 8);
  close();
});

test('registrar, deshacer y navegar con bisel y botón atrás', () => {
  const { w, d, close } = boot();
  d.querySelector('[data-type=feed_left]').click();
  assert.equal(d.getElementById('center-title').textContent, 'Pecho Izq');
  d.querySelector('[data-type=feed_left]').click();
  d.querySelector('[data-type=poop]').click();
  assert.match(d.getElementById('toast').textContent, /Deshacer/);
  d.getElementById('toast').click(); // deshace la caca

  d.dispatchEvent(new w.CustomEvent('rotarydetent', { detail: { direction: 'CW' } }));
  assert.equal(d.getElementById('history').style.display, 'block');
  const items = d.querySelectorAll('#history-list li');
  assert.equal(items.length, 1);
  assert.match(items[0].textContent, /Pecho Izq/);

  const back = new w.Event('tizenhwkey');
  back.keyName = 'back';
  w.dispatchEvent(back);
  assert.equal(d.getElementById('home').style.display, 'block');
  close();
});
