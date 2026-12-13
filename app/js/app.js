/*
 * app.js — interfaz del reloj (pantalla circular 360x360).
 * Solo ES5 (ver CLAUDE.md). Depende de BabyEvents (events.js).
 *
 * Pantallas:
 *   - home:    anillo de 8 botones + centro con la última toma / temporizador activo.
 *   - history: lista de los últimos eventos; el bisel o el swipe hacen scroll.
 * Controles físicos:
 *   - Bisel giratorio (evento `rotarydetent`): en home cambia a historial; en historial hace scroll.
 *   - Botón atrás (evento `tizenhwkey`, keyName "back"): historial -> home; home -> salir.
 */
(function () {
  'use strict';

  var E = window.BabyEvents;
  var TYPES = E.EVENT_TYPES;
  var FEED_TYPES = ['feed_left', 'feed_right', 'bottle'];
  var ORDER = ['feed_left', 'feed_right', 'bottle', 'poop', 'pee', 'bath', 'sleep', 'medicine'];
  var RING_RADIUS = 132; // px desde el centro (pantalla de 360, botones de 64)
  var BUTTON_SIZE = 64;
  var TOAST_MS = 4000;

  var store = E.createStore(window.localStorage);
  var screen = 'home';
  var toastTimer = null;
  var tickTimer = null;

  function $(id) { return document.getElementById(id); }

  // ---------- Home ----------
  function buildRing() {
    var ring = $('ring');
    ring.innerHTML = '';
    for (var i = 0; i < ORDER.length; i++) {
      var type = ORDER[i];
      // Empezamos arriba (-90º) y vamos en sentido horario.
      var angle = (-90 + i * (360 / ORDER.length)) * Math.PI / 180;
      var x = 180 + RING_RADIUS * Math.cos(angle) - BUTTON_SIZE / 2;
      var y = 180 + RING_RADIUS * Math.sin(angle) - BUTTON_SIZE / 2;
      var btn = document.createElement('button');
      btn.className = 'ev-btn';
      btn.setAttribute('data-type', type);
      btn.style.left = x + 'px';
      btn.style.top = y + 'px';
      btn.style.backgroundColor = TYPES[type].color;
      btn.textContent = TYPES[type].short;
      btn.addEventListener('click', onTap);
      ring.appendChild(btn);
    }
  }

  function onTap(evt) {
    var type = evt.currentTarget.getAttribute('data-type');
    var ev = store.tap(type);
    vibrate();
    if (TYPES[type].timed && !ev.end) {
      toast(TYPES[type].label + ' iniciado', false);
    } else {
      toast(TYPES[type].label + ' ' + E.formatClock(ev.end || ev.start) + ' · Deshacer', true);
    }
    render();
  }

  function renderHome() {
    var now = Date.now();
    var buttons = document.querySelectorAll('.ev-btn');
    var activeType = null;
    for (var i = 0; i < buttons.length; i++) {
      var type = buttons[i].getAttribute('data-type');
      var active = store.isActive(type);
      buttons[i].className = 'ev-btn' + (active ? ' active' : '');
      if (active && !activeType) { activeType = type; }
    }
    var lastFeed = store.lastOfAny(FEED_TYPES);
    if (activeType) {
      // Cronómetro en curso: el centro muestra el tiempo transcurrido.
      $('center-title').textContent = TYPES[activeType].label;
      $('center-main').textContent = E.formatDuration(now - store.activeSince(activeType));
      $('center-sub').textContent = 'toca de nuevo para parar';
      return;
    }
    $('center-title').textContent = 'Última toma';
    $('center-main').textContent = lastFeed ? E.formatAgo(lastFeed.end || lastFeed.start, now) : '—';
    $('center-sub').textContent = lastFeed ?
      TYPES[lastFeed.type].label + ' ' + E.formatClock(lastFeed.start) : '';
  }

  // ---------- Historial ----------
  function renderHistory() {
    var list = $('history-list');
    var items = store.list(50);
    list.innerHTML = '';
    if (!items.length) {
      list.innerHTML = '<li class="empty">Sin registros</li>';
      return;
    }
    for (var i = 0; i < items.length; i++) {
      var ev = items[i];
      var li = document.createElement('li');
      var dur = ev.end ? ' · ' + E.formatDuration(ev.end - ev.start) : '';
      li.innerHTML = '<span class="dot" style="background:' + TYPES[ev.type].color + '"></span>' +
        '<span class="time">' + E.formatClock(ev.start) + '</span> ' +
        TYPES[ev.type].label + dur;
      list.appendChild(li);
    }
  }

  // ---------- Navegación ----------
  function show(name) {
    screen = name;
    $('home').style.display = name === 'home' ? 'block' : 'none';
    $('history').style.display = name === 'history' ? 'block' : 'none';
    render();
  }

  function render() {
    if (screen === 'home') { renderHome(); } else { renderHistory(); }
  }

  function onRotary(evt) {
    var dir = evt.detail && evt.detail.direction; // "CW" | "CCW"
    if (screen === 'home') {
      if (dir === 'CW') { show('history'); }
    } else {
      var list = $('history');
      if (dir === 'CCW' && list.scrollTop <= 0) { show('home'); return; }
      list.scrollTop += dir === 'CW' ? 60 : -60;
    }
  }

  function onHwKey(evt) {
    if (evt.keyName !== 'back') { return; }
    if (screen !== 'home') { show('home'); return; }
    try {
      window.tizen.application.getCurrentApplication().exit();
    } catch (ignore) { /* fuera del reloj (navegador) no hay API tizen */ }
  }

  // ---------- Utilidades ----------
  function toast(text, undoable) {
    var el = $('toast');
    el.textContent = text;
    el.className = 'toast show' + (undoable ? ' undoable' : '');
    el.onclick = undoable ? function () {
      store.undo();
      hideToast();
      render();
    } : null;
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(hideToast, TOAST_MS);
  }

  function hideToast() {
    $('toast').className = 'toast';
  }

  function vibrate() {
    try { if (navigator.vibrate) { navigator.vibrate(60); } } catch (ignore) { /* sin vibración */ }
  }

  function onVisibility() {
    if (document.hidden) {
      clearInterval(tickTimer);
      tickTimer = null;
    } else {
      render();
      startTick();
    }
  }

  function startTick() {
    if (!tickTimer) { tickTimer = setInterval(render, 1000); }
  }

  function init() {
    buildRing();
    $('to-history').addEventListener('click', function () { show('history'); });
    document.addEventListener('rotarydetent', onRotary);
    window.addEventListener('tizenhwkey', onHwKey);
    document.addEventListener('visibilitychange', onVisibility);
    show('home');
    startTick();
  }

  window.addEventListener('load', init);
}());
