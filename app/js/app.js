/*
 * app.js — interfaz del reloj (pantalla circular 360x360), estilo «Nube».
 * Solo ES5 (ver CLAUDE.md). Depende de BabyEvents (events.js). Toda la lógica testeable
 * (pasos del dial, resumen, formatos) vive en events.js; aquí solo hay DOM y navegación.
 *
 * Pantallas:
 *   - home:   anillo de 8 acciones; el bisel mueve la selección y el centro abre la marcada.
 *             El centro muestra la última toma, hace cuánto y qué pecho toca.
 *   - dial:   pasos con el bisel (duración / ml / medicina y luego "¿cuándo?") y Guardar.
 *   - chrono: cronómetro de una toma en curso (sobrevive a cerrar la app).
 *   - log:    registro por días; el bisel recorre filas; tocar la marcada ofrece borrarla.
 *   - side:   «¿Otra vez el derecho?» si se elige el mismo pecho que en la última toma.
 *   - alarm:  aviso "¡Toca toma!" 3 h después del inicio de la última toma (pecho o biberón).
 *             Se programa con tizen.alarm, que abre la app a esa hora aunque esté cerrada.
 * Controles físicos:
 *   - Bisel (`rotarydetent`, detail.direction "CW"/"CCW").
 *   - Atrás (`tizenhwkey` "back"): paso anterior del dial / inicio / salir de la app.
 */
(function () {
  'use strict';

  var E = window.BabyEvents;
  var TYPES = E.EVENT_TYPES;
  var DIAL = E.DIAL;
  var MIN_MS = 60000;
  var TOAST_MS = 4000;
  var RING = ['feed_left', 'feed_right', 'bottle', 'pee', 'poop', 'bath', 'medicine', 'log'];
  var RING_RADIUS = 132;
  var BUTTON_SIZE = 64;
  var ARC_R = 166;
  var ARC_LEN = 2 * Math.PI * ARC_R;
  var LOG_ROW = 56;
  var LOG_ANCHOR = 104; // px dentro del visor donde queda la fila marcada (hacia el centro)

  // Pasos de cada flujo. Caca y pis no tienen pasos: un toque y listo.
  var FLOWS = {
    feed_left: ['duration', 'ago', 'alarm'],
    feed_right: ['duration', 'ago', 'alarm'],
    bottle: ['amount', 'ago', 'alarm'],
    bath: ['ago'],
    medicine: ['medicine', 'ago'],
    poop: [],
    pee: []
  };
  var QUESTIONS = {
    duration: '¿Cuánto rato?', amount: '¿Cuánta leche?', medicine: '¿Qué medicina?', ago: '¿Cuándo fue?',
    alarm: '¿Aviso en?'
  };
  var ALARM_ROW_ID = '__alarm'; // fila especial del registro para cambiar el aviso
  var BADGES = { feed_left: 'I', feed_right: 'D' };
  var SIDE_NAMES = { feed_left: 'Izquierdo', feed_right: 'Derecho' };
  var SIDE_SHORT = { feed_left: 'Izq.', feed_right: 'Der.' };
  var LOG_COLOR = '#e9e7e4';

  // Iconos de trazo (24x24) del prototipo.
  var ICONS = {
    breast: 'M3 18c0-5 4-9.5 9-9.5s9 4.5 9 9.5 M3 18h18 M10.4 13.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0 M8 5.5c1.2-1.3 2.5-2 4-2s2.8.7 4 2',
    bottle: 'M10 2.5h4 M9 4.5h6 M8.5 7a2.5 2.5 0 0 1 2.5-2.5h2A2.5 2.5 0 0 1 15.5 7v12.5a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z M8.5 11h3 M8.5 14.5h3 M8.5 18h3',
    poop: 'M6.5 20.5h11a3 3 0 0 0 .5-6 2.6 2.6 0 0 0-1.6-4.6A3.2 3.2 0 0 0 12.5 4c.2 1.6-1 2.6-2.5 3a2.6 2.6 0 0 0-1.6 4.4 3 3 0 0 0-1.9 9.1z M10 15.2v.3 M14 15.2v.3 M10.3 17.6c1 .7 2.4.7 3.4 0',
    pee: 'M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z M9.3 14.5a2.7 2.7 0 0 0 2.7 2.7',
    bath: 'M11.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0 M18.4 7.3h2.8l-2.3 1.9 M15.6 7v.3 M12.5 11.2C10 11.5 8.8 10.3 8.3 8.8 6 9.6 3.5 11.5 3.5 14.5c0 3.4 3 5.5 7 5.5h3.5c3.3 0 6-2.6 6-6 0-1.2-.3-2.2-.9-3',
    med: 'M10.5 3.5l-7 7a4.95 4.95 0 0 0 7 7l7-7a4.95 4.95 0 0 0-7-7z M7 7l7 7 M17 17.5h4.5 M19.25 15.25v4.5',
    sleep: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z M10 20.5a2 2 0 0 0 4 0',
    log: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01'
  };
  var ICON_OF = {
    feed_left: 'breast', feed_right: 'breast', bottle: 'bottle', pee: 'pee', poop: 'poop',
    bath: 'bath', medicine: 'med', sleep: 'sleep', log: 'log', alarm: 'bell'
  };

  var store = E.createStore(window.localStorage);
  var settings = E.loadSettings(window.localStorage);
  var ui = {
    screen: 'home',
    sel: 0,        // índice del anillo marcado con el bisel
    // flow: { type, mode: 'log'|'chrono'|'edit', steps, step, idx: { duration, ago, amount, medicine, alarm }, src }
    flow: null,
    chronoType: null,
    logSel: 0,
    logIds: [],
    confirmId: null,
    pendingSide: null // pecho que se quiere repetir, a la espera de confirmación
  };
  var toastTimer = null;
  var buzzTimer = null;
  var BUZZ_MS = 2500;      // vibración repetida mientras el aviso está en pantalla
  var BUZZ_MAX = 12;       // ~30 s como mucho
  var buzzCount = 0;
  var tickTimer = null;

  function $(id) { return document.getElementById(id); }

  function colorOf(type) { return TYPES[type] ? TYPES[type].color : LOG_COLOR; }
  function labelOf(type) { return type === 'log' ? 'Registro' : TYPES[type].label; }

  function iconSvg(type, size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      ICONS[ICON_OF[type]] + '"></path></svg>';
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(min) { return Math.floor(min / 60) + ':' + pad(min % 60); }

  // ---------- Inicio ----------
  function buildRing() {
    var ring = $('ring');
    ring.innerHTML = '';
    for (var i = 0; i < RING.length; i++) {
      var type = RING[i];
      // -112,5º: los dos pechos quedan a izquierda y derecha de las 12.
      var angle = (-112.5 + i * 45) * Math.PI / 180;
      var btn = document.createElement('button');
      btn.className = 'ev-btn';
      btn.setAttribute('data-type', type);
      btn.setAttribute('aria-label', labelOf(type));
      btn.style.left = (180 + RING_RADIUS * Math.cos(angle) - BUTTON_SIZE / 2).toFixed(1) + 'px';
      btn.style.top = (180 + RING_RADIUS * Math.sin(angle) - BUTTON_SIZE / 2).toFixed(1) + 'px';
      btn.style.backgroundColor = colorOf(type);
      var html = iconSvg(type, 30);
      if (BADGES[type]) {
        html += '<span class="badge" style="color:' + colorOf(type) + '">' + BADGES[type] + '</span>';
      }
      btn.innerHTML = html;
      btn.addEventListener('click', onRingTap);
      ring.appendChild(btn);
    }
  }

  function onRingTap(evt) {
    var type = evt.currentTarget.getAttribute('data-type');
    ui.sel = RING.indexOf(type);
    openAction(type);
  }

  function renderHome() {
    var now = Date.now();
    var running = store.runningType(E.FEED_SIDES);
    var buttons = document.querySelectorAll('.ev-btn');
    for (var i = 0; i < buttons.length; i++) {
      var t = buttons[i].getAttribute('data-type');
      buttons[i].className = 'ev-btn' + (i === ui.sel ? ' sel' : '') + (t === running ? ' running' : '');
    }
    var selType = RING[ui.sel];
    var chip = $('center-chip');
    chip.textContent = labelOf(selType) + ' ›';
    chip.style.backgroundColor = colorOf(selType);

    if (running) {
      $('center-title').textContent = 'EN CURSO';
      $('center-main').textContent = SIDE_NAMES[running];
      $('center-main').style.color = colorOf(running);
      $('center-detail').textContent = E.formatDuration(now - store.activeSince(running));
      $('center-ago').textContent = 'toca para ver';
      chip.textContent = 'Cronómetro ›';
      chip.style.backgroundColor = colorOf(running);
      return;
    }
    var last = store.lastFeed();
    $('center-title').textContent = 'ÚLTIMA TOMA';
    if (!last) {
      $('center-main').textContent = 'Sin datos';
      $('center-main').style.color = '#a8a29e';
      $('center-detail').textContent = 'Aún no hay tomas';
      $('center-ago').textContent = '';
      return;
    }
    var detail = E.formatDetail(last);
    $('center-main').textContent = SIDE_NAMES[last.type];
    $('center-main').style.color = colorOf(last.type);
    // Dos líneas cortas para que quepan en el círculo central de 184 px.
    $('center-detail').textContent = (detail ? detail + ' · ' : '') + 'toca ' + SIDE_SHORT[store.suggestedSide()];
    $('center-ago').textContent = E.formatAgo(last.start, now);
  }

  function onCenterTap() {
    var running = store.runningType(E.FEED_SIDES);
    if (running) { openChrono(running); return; }
    openAction(RING[ui.sel]);
  }

  // ---------- Acciones ----------
  // `confirmed`: ya se aceptó repetir el pecho de la última toma.
  function openAction(type, confirmed) {
    if (type === 'log') { openLog(); return; }
    if (!confirmed && store.isSameSideAsLast(type)) {
      ui.pendingSide = type;
      show('side');
      return;
    }
    var steps = FLOWS[type];
    if (!steps.length) {
      saved(store.tap(type));
      return;
    }
    var last = store.lastOf(type);
    var durIdx = E.dialIndexOf(DIAL.duration, 10);
    var mlIdx = E.dialIndexOf(DIAL.amount, 90);
    if (last && typeof last.end === 'number') {
      durIdx = E.dialIndexOf(DIAL.duration, Math.round((last.end - last.start) / MIN_MS));
    }
    if (last && typeof last.amount === 'number') { mlIdx = E.dialIndexOf(DIAL.amount, last.amount); }
    ui.flow = {
      type: type, mode: 'log', steps: steps, step: 0, src: null,
      idx: { duration: durIdx, amount: mlIdx, medicine: 0, ago: 0, alarm: alarmIdx(E.defaultAlarmMin(settings, type)) }
    };
    show('dial');
  }

  function alarmIdx(min) { return E.dialIndexOf(DIAL.alarm, min); }

  // El aviso elegido pasa a ser el valor por defecto para ese tipo (pecho o biberón).
  function rememberAlarm(type, min) {
    settings.alarmMin[E.alarmKind(type)] = min;
    E.saveSettings(window.localStorage, settings);
  }

  // Abre el dial solo con el paso del aviso para cambiarlo en la última toma.
  function openAlarmEdit() {
    var src = store.alarmSource();
    if (!src) { return; }
    var min = src.alarmMin !== null ? src.alarmMin : E.defaultAlarmMin(settings, src.type);
    ui.flow = { type: src.type, mode: 'edit', steps: ['alarm'], step: 0, src: src, idx: { alarm: alarmIdx(min) } };
    show('dial');
  }

  function currentStep() { return ui.flow.steps[ui.flow.step]; }

  function moveDial(dir) {
    var step = currentStep();
    ui.flow.idx[step] = E.dialMove(DIAL[step], ui.flow.idx[step], dir);
    renderDial();
  }

  function nextStep() {
    var f = ui.flow;
    var steps = f.steps;
    var step = currentStep();
    if (f.step < steps.length - 1) {
      // Una toma de 14 min empezó como mínimo hace 14 min.
      if (step === 'duration') { f.idx.ago = E.dialIndexOf(DIAL.ago, DIAL.duration[f.idx.duration]); }
      f.step++;
      renderDial();
      return;
    }
    if (f.mode === 'chrono') { beginChrono(f.type, DIAL.alarm[f.idx.alarm]); return; }
    if (f.mode === 'edit') {
      var min = DIAL.alarm[f.idx.alarm];
      store.setAlarmMin(f.src, min);
      ui.flow = null;
      syncAlarm();
      show('home');
      toast('✓ Aviso · ' + E.formatAlarm(min));
      return;
    }
    var opts = { agoMin: DIAL.ago[f.idx.ago] };
    if (steps.indexOf('alarm') !== -1) {
      opts.alarmMin = DIAL.alarm[f.idx.alarm];
      rememberAlarm(f.type, opts.alarmMin);
    }
    if (steps.indexOf('duration') !== -1) { opts.durationMin = DIAL.duration[f.idx.duration]; }
    if (steps.indexOf('amount') !== -1) { opts.amount = DIAL.amount[f.idx.amount]; }
    if (steps.indexOf('medicine') !== -1) { opts.med = DIAL.medicine[f.idx.medicine]; }
    var ev = store.logPast(f.type, opts);
    ui.flow = null;
    show('home');
    saved(ev);
  }

  function setArc(arcId, knobId, frac, color) {
    var arc = $(arcId);
    arc.setAttribute('stroke-dasharray', (frac * ARC_LEN).toFixed(1) + ' ' + ARC_LEN.toFixed(1));
    arc.style.stroke = color;
    if (knobId) {
      var a = (frac * 360 - 90) * Math.PI / 180;
      var knob = $(knobId);
      knob.setAttribute('cx', (180 + ARC_R * Math.cos(a)).toFixed(1));
      knob.setAttribute('cy', (180 + ARC_R * Math.sin(a)).toFixed(1));
      knob.style.stroke = color;
    }
  }

  // Fracción del arco: una vuelta = 1 hora para tiempos; proporcional para ml y medicinas.
  function minutesFrac(v) {
    if (v === 0) { return 0; }
    return v % 60 === 0 ? 1 : (v % 60) / 60;
  }

  // Inicio de la toma del flujo actual, para decir a qué hora sonará el aviso.
  function flowStart() {
    var f = ui.flow;
    if (f.mode === 'edit') { return f.src.start; }
    if (f.mode === 'chrono') { return Date.now(); }
    return Date.now() - DIAL.ago[f.idx.ago] * MIN_MS;
  }

  function renderDial() {
    var f = ui.flow;
    var steps = f.steps;
    var step = currentStep();
    var idx = f.idx[step];
    var v = DIAL[step][idx];
    var color = colorOf(f.type);
    var pre = '';
    var big = '';
    var unit = '';
    var sub = 'Gira el bisel';
    var frac = 0;
    var small = false;
    if (step === 'duration') {
      frac = minutesFrac(v);
      big = v < 60 ? String(v) : hm(v);
      unit = v < 60 ? 'min' : 'h';
      sub = v < 60 ? '1 vuelta = 1 hora' : hm(v).replace(':', ' h ') + ' min';
    } else if (step === 'ago') {
      frac = minutesFrac(v);
      if (v === 0) {
        big = 'Ahora';
        small = true;
      } else {
        pre = 'hace';
        big = v < 60 ? String(v) : hm(v);
        unit = v < 60 ? 'min' : 'h';
      }
      sub = 'a las ' + E.formatClock(Date.now() - v * MIN_MS);
    } else if (step === 'amount') {
      frac = idx / (DIAL.amount.length - 1);
      big = String(v);
      unit = 'ml';
    } else if (step === 'medicine') {
      frac = (idx + 1) / DIAL.medicine.length;
      big = v;
      small = true;
      sub = (idx + 1) + ' de ' + DIAL.medicine.length + ' · gira el bisel';
    } else if (step === 'alarm') {
      frac = v / DIAL.alarm[DIAL.alarm.length - 1];
      if (v === 0) {
        big = 'Sin aviso';
        small = true;
        sub = 'No sonará';
      } else {
        big = v < 60 ? String(v) : hm(v);
        unit = v < 60 ? 'min' : 'h';
        sub = 'sonará a las ' + E.formatClock(flowStart() + v * MIN_MS);
      }
    }
    var head = labelOf(f.type) + ' · ' + (f.step + 1) + '/' + steps.length;
    if (f.mode === 'chrono') { head = labelOf(f.type) + ' · cronómetro'; }
    if (f.mode === 'edit') { head = 'Aviso · ' + labelOf(f.type) + ' ' + E.formatClock(f.src.start); }
    $('dial-head').textContent = head;
    $('dial-question').textContent = step === 'ago' && E.FEED_SIDES.indexOf(f.type) !== -1 ?
      '¿Cuándo empezó?' : QUESTIONS[step];
    $('dial-pre').textContent = pre;
    $('dial-big').className = 'dial-big' + (small ? ' small' : '');
    $('dial-big').style.color = color;
    $('dial-big').innerHTML = '';
    $('dial-big').appendChild(document.createTextNode(big));
    if (unit) {
      var u = document.createElement('span');
      u.className = 'unit';
      u.textContent = unit;
      $('dial-big').appendChild(u);
    }
    $('dial-sub').textContent = sub;
    $('dial-cta').textContent = f.step < steps.length - 1 ? 'Siguiente' : (f.mode === 'chrono' ? 'Empezar' : 'Guardar');
    $('dial-cta').style.backgroundColor = color;
    $('dial-chrono').style.display = step === 'duration' ? 'block' : 'none';
    setArc('dial-arc', 'dial-knob', frac, color);
  }

  // ---------- Cronómetro ----------
  // Desde el paso de duración: antes de empezar, pregunta el aviso.
  function startChrono() {
    var type = ui.flow.type;
    ui.flow = {
      type: type, mode: 'chrono', steps: ['alarm'], step: 0, src: null,
      idx: { alarm: alarmIdx(E.defaultAlarmMin(settings, type)) }
    };
    renderDial();
  }

  function beginChrono(type, alarmMin) {
    rememberAlarm(type, alarmMin);
    store.start(type, { alarmMin: alarmMin });
    ui.flow = null;
    syncAlarm();
    vibrate();
    openChrono(type);
  }

  function openChrono(type) {
    ui.chronoType = type;
    show('chrono');
  }

  function renderChrono() {
    var type = ui.chronoType;
    var since = store.activeSince(type);
    if (since === null) { show('home'); return; }
    var sec = Math.max(0, Math.floor((Date.now() - since) / 1000));
    var color = colorOf(type);
    $('chrono-label').textContent = labelOf(type) + ' · en curso';
    $('chrono-time').textContent = E.formatDuration(sec * 1000);
    $('chrono-time').style.color = color;
    $('chrono-since').textContent = 'desde las ' + E.formatClock(since);
    $('chrono-stop').style.backgroundColor = color;
    setArc('chrono-arc', null, ((sec % 60) || 0.5) / 60, color);
  }

  function stopChrono() {
    var ev = store.stop(ui.chronoType);
    ui.chronoType = null;
    show('home');
    if (ev) { saved(ev); }
  }

  function cancelChrono() {
    store.cancel(ui.chronoType);
    syncAlarm();
    ui.chronoType = null;
    show('home');
  }

  // ---------- Registro ----------
  function openLog() {
    ui.logSel = 0;
    ui.confirmId = null;
    show('log');
  }

  function renderLog() {
    var now = Date.now();
    var s = store.daySummary();
    $('log-summary').textContent = 'Hoy: ' + s.feeds + ' tomas · ' + s.poop + ' cacas · ' + s.pee + ' pis';
    var items = store.list(100);
    var list = $('log-list');
    list.innerHTML = '';
    ui.logIds = [];
    if (!items.length) {
      list.innerHTML = '<div class="log-empty">Sin registros</div>';
      list.style.webkitTransform = list.style.transform = 'translateY(0)';
      return;
    }
    // Primera fila: el aviso de la última toma, para poder cambiarlo.
    var src = store.alarmSource();
    var rows = src ? [{ id: ALARM_ROW_ID, type: 'alarm', start: src.start }].concat(items) : items;
    if (ui.logSel > rows.length - 1) { ui.logSel = rows.length - 1; }
    var lastDay = '';
    var y = 0;
    var selTop = 0;
    for (var i = 0; i < rows.length; i++) {
      var ev = rows[i];
      if (ev.id === ALARM_ROW_ID) {
        if (i === ui.logSel) { selTop = y; }
        list.appendChild(alarmRow(src, i));
        ui.logIds.push(ALARM_ROW_ID);
        y += LOG_ROW;
        continue;
      }
      var day = E.dayLabel(ev.start, now);
      if (day !== lastDay) {
        var h = document.createElement('div');
        h.className = 'log-day';
        h.textContent = day;
        list.appendChild(h);
        lastDay = day;
        y += LOG_ROW;
      }
      if (i === ui.logSel) { selTop = y; }
      var row = document.createElement('button');
      row.className = 'log-row' + (i === ui.logSel ? ' sel' : '');
      row.setAttribute('data-index', String(i));
      var detail = E.formatDetail(ev) || (ev.type === 'bath' ? 'Baño' : (ev.type === 'poop' || ev.type === 'pee' ? 'Pañal' : ''));
      row.innerHTML = '<span class="log-dot" style="background:' + colorOf(ev.type) + '">' + iconSvg(ev.type, 22) + '</span>' +
        '<span class="log-label"></span><span class="log-detail"></span><span class="log-time"></span>';
      row.querySelector('.log-label').textContent = labelOf(ev.type);
      row.querySelector('.log-detail').textContent = detail;
      row.querySelector('.log-time').textContent = E.formatClock(ev.start);
      row.addEventListener('click', onLogRowTap);
      list.appendChild(row);
      ui.logIds.push(ev.id);
      y += LOG_ROW;
    }
    var shift = 'translateY(' + Math.min(0, LOG_ANCHOR - selTop) + 'px)';
    list.style.webkitTransform = shift;
    list.style.transform = shift;
    renderConfirm();
  }

  function alarmRow(src, i) {
    var at = store.feedAlarmAt(settings);
    var min = src.alarmMin !== null ? src.alarmMin : E.defaultAlarmMin(settings, src.type);
    var row = document.createElement('button');
    row.className = 'log-row alarm-row' + (i === ui.logSel ? ' sel' : '');
    row.setAttribute('data-index', String(i));
    row.innerHTML = '<span class="log-dot" style="background:' + LOG_COLOR + '">' + iconSvg('alarm', 22) + '</span>' +
      '<span class="log-label"></span><span class="log-detail"></span><span class="log-time"></span>';
    row.querySelector('.log-label').textContent = 'Aviso';
    row.querySelector('.log-detail').textContent = min > 0 ? E.formatAlarm(min) + ' tras la toma' : 'Sin aviso';
    row.querySelector('.log-time').textContent = at !== null ? E.formatClock(at) : '—';
    row.addEventListener('click', onLogRowTap);
    return row;
  }

  function onLogRowTap(evt) {
    var i = parseInt(evt.currentTarget.getAttribute('data-index'), 10);
    if (i !== ui.logSel) {
      ui.logSel = i;
      renderLog();
      return;
    }
    if (ui.logIds[i] === ALARM_ROW_ID) { openAlarmEdit(); return; }
    ui.confirmId = ui.logIds[i];
    renderConfirm();
  }

  function renderConfirm() {
    var box = $('log-confirm');
    var ev = null;
    var items = store.list();
    for (var i = 0; i < items.length && ui.confirmId !== null; i++) {
      if (items[i].id === ui.confirmId) { ev = items[i]; }
    }
    if (!ev) {
      ui.confirmId = null;
      box.style.display = 'none';
      $('log-viewport').style.display = 'block';
      return;
    }
    $('log-viewport').style.display = 'none'; // la lista transformada se saldría del círculo
    $('log-confirm-text').textContent = '¿Borrar ' + labelOf(ev.type) + ' de las ' + E.formatClock(ev.start) + '?';
    box.style.display = 'block';
  }

  function confirmDelete() {
    if (ui.confirmId !== null) { store.remove(ui.confirmId); }
    ui.confirmId = null;
    syncAlarm();
    vibrate();
    renderLog();
  }

  function cancelDelete() {
    ui.confirmId = null;
    renderLog();
  }

  // ---------- Navegación ----------
  var SCREENS = ['home', 'dial', 'chrono', 'log', 'side', 'alarm'];

  function show(name) {
    ui.screen = name;
    for (var i = 0; i < SCREENS.length; i++) {
      $(SCREENS[i]).style.display = SCREENS[i] === name ? 'block' : 'none';
    }
    if (name !== 'home') { hideToast(); }
    render();
  }

  function render() {
    if (ui.screen === 'home') { renderHome(); }
    else if (ui.screen === 'dial') { renderDial(); }
    else if (ui.screen === 'chrono') { renderChrono(); }
    else if (ui.screen === 'log') { renderLog(); }
    else if (ui.screen === 'side') { renderSide(); }
    else if (ui.screen === 'alarm') { renderAlarm(); }
  }

  // ---------- Confirmar mismo pecho ----------
  function renderSide() {
    var type = ui.pendingSide;
    var other = type === 'feed_left' ? 'feed_right' : 'feed_left';
    var name = SIDE_NAMES[type].toLowerCase();
    var last = store.lastFeed();
    $('side-title').textContent = '¿Otra vez el ' + name + '?';
    $('side-title').style.color = colorOf(type);
    $('side-text').textContent = 'La última toma fue el ' + name + (last ? ', ' + E.formatAgo(last.start, Date.now()) : '') + '.';
    $('side-yes').textContent = 'Sí, ' + name;
    $('side-yes').style.backgroundColor = colorOf(type);
    $('side-switch').textContent = 'Cambiar a ' + SIDE_SHORT[other].toLowerCase();
    $('side-switch').style.color = colorOf(other);
    $('side-switch').style.borderColor = colorOf(other);
  }

  function confirmSide(sameSide) {
    var type = ui.pendingSide;
    ui.pendingSide = null;
    if (!type) { show('home'); return; }
    var chosen = sameSide ? type : (type === 'feed_left' ? 'feed_right' : 'feed_left');
    ui.sel = RING.indexOf(chosen);
    openAction(chosen, true);
  }

  // ---------- Aviso "toca toma" ----------
  function loadAlarm() {
    try {
      var rec = JSON.parse(window.localStorage.getItem(E.ALARM_KEY));
      return rec && typeof rec.at === 'number' ? rec : null;
    } catch (ignore) {
      return null;
    }
  }

  function saveAlarm(rec) {
    try {
      if (rec) { window.localStorage.setItem(E.ALARM_KEY, JSON.stringify(rec)); }
      else { window.localStorage.removeItem(E.ALARM_KEY); }
    } catch (ignore) { /* sin almacenamiento: el aviso en pantalla sigue funcionando */ }
  }

  function appId() {
    try { return window.tizen.application.getCurrentApplication().appInfo.id; } catch (ignore) { return null; }
  }

  // Ajusta la alarma del sistema a la última toma. Llamar tras cualquier cambio en las tomas.
  function syncAlarm() {
    var rec = loadAlarm();
    // Si el aviso está sonando y no hay una toma nueva, no lo tocamos.
    var target = store.feedAlarmAt(settings);
    if (E.alarmDue(rec, Date.now()) && (target === null || target <= rec.at)) { return; }
    var plan = E.planAlarm(rec, target, Date.now());
    if (plan.removeId) {
      try { window.tizen.alarm.remove(plan.removeId); } catch (ignore) { /* ya no existía o sin API */ }
    }
    if (plan.add !== null) {
      try {
        var id = appId();
        if (id) {
          var alarm = new window.tizen.AlarmAbsolute(new Date(plan.add));
          window.tizen.alarm.add(alarm, id);
          plan.rec.id = alarm.id;
        }
      } catch (err) {
        // En el navegador no hay tizen: el aviso saldrá igualmente si la app está abierta.
        plan.rec.id = null;
      }
    }
    if (plan.rec !== rec) { saveAlarm(plan.rec); }
  }

  function checkAlarm() {
    if (ui.screen === 'alarm') { return; }
    if (E.alarmDue(loadAlarm(), Date.now())) {
      ui.flow = null;
      show('alarm');
      startBuzz();
    }
  }

  function renderAlarm() {
    var any = store.lastOfAny(E.ALARM_TYPES);
    var side = store.suggestedSide();
    $('alarm-side').textContent = side ? 'Toca ' + SIDE_NAMES[side].toLowerCase() : '';
    $('alarm-side').style.color = side ? colorOf(side) : '#f7f4f0';
    $('alarm-last').textContent = any ? labelOf(any.type) + ' ' + E.formatAgo(any.start, Date.now()) : '';
  }

  function startBuzz() {
    stopBuzz();
    buzzCount = 0;
    try { window.tizen.power.turnScreenOn(); } catch (ignore) { /* sin API en el navegador */ }
    buzz();
    buzzTimer = setInterval(buzz, BUZZ_MS);
  }

  function buzz() {
    buzzCount++;
    if (buzzCount > BUZZ_MAX) { stopBuzz(); return; }
    try { if (navigator.vibrate) { navigator.vibrate([600, 300, 600]); } } catch (ignore) { /* sin vibración */ }
  }

  function stopBuzz() {
    if (buzzTimer) { clearInterval(buzzTimer); buzzTimer = null; }
    try { if (navigator.vibrate) { navigator.vibrate(0); } } catch (ignore) { /* sin vibración */ }
  }

  function ackAlarm() {
    var rec = loadAlarm();
    if (rec) {
      rec.acked = true;
      saveAlarm(rec);
    }
    stopBuzz();
    show('home');
  }

  function onRotary(evt) {
    var dir = evt.detail && evt.detail.direction === 'CCW' ? -1 : 1;
    if (ui.screen === 'home') {
      ui.sel = (ui.sel + dir + RING.length) % RING.length;
      renderHome();
    } else if (ui.screen === 'dial') {
      moveDial(dir);
    } else if (ui.screen === 'log' && ui.confirmId === null) {
      var max = Math.max(0, ui.logIds.length - 1);
      ui.logSel = Math.max(0, Math.min(max, ui.logSel + dir));
      renderLog();
    }
  }

  function goBack() {
    if (ui.screen === 'alarm') {
      ackAlarm();
      return true;
    }
    if (ui.screen === 'dial' && ui.flow && ui.flow.mode === 'chrono') {
      // Atrás desde «¿Aviso en?» del cronómetro vuelve a la duración.
      ui.flow.mode = 'log';
      ui.flow.steps = FLOWS[ui.flow.type];
      ui.flow.step = 0;
      ui.flow.idx = { duration: E.dialIndexOf(DIAL.duration, 10), amount: 0, medicine: 0, ago: 0, alarm: ui.flow.idx.alarm };
      renderDial();
      return true;
    }
    if (ui.screen === 'dial' && ui.flow && ui.flow.step > 0) {
      ui.flow.step--;
      renderDial();
      return true;
    }
    if (ui.screen === 'dial' && ui.flow && ui.flow.mode === 'edit') {
      ui.flow = null;
      openLog();
      return true;
    }
    if (ui.screen === 'log' && ui.confirmId !== null) {
      cancelDelete();
      return true;
    }
    if (ui.screen !== 'home') {
      ui.pendingSide = null;
      ui.flow = null; // el cronómetro sigue corriendo aunque se vuelva al inicio
      show('home');
      return true;
    }
    return false;
  }

  function onHwKey(evt) {
    if (evt.keyName !== 'back') { return; }
    if (goBack()) { return; }
    try {
      window.tizen.application.getCurrentApplication().exit();
    } catch (ignore) { /* fuera del reloj (navegador) no hay API tizen */ }
  }

  // ---------- Toast y utilidades ----------
  function saved(ev) {
    syncAlarm();
    vibrate();
    var detail = E.formatDetail(ev);
    toast('✓ ' + labelOf(ev.type) + (detail ? ' · ' + detail : ''));
  }

  function toast(text) {
    $('toast-text').textContent = text;
    $('toast').className = 'toast show';
    if (toastTimer) { clearTimeout(toastTimer); }
    toastTimer = setTimeout(hideToast, TOAST_MS);
  }

  function hideToast() {
    $('toast').className = 'toast';
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  }

  function onUndo() {
    store.undo();
    syncAlarm();
    hideToast();
    render();
  }

  function vibrate() {
    try { if (navigator.vibrate) { navigator.vibrate(60); } } catch (ignore) { /* sin vibración */ }
  }

  // Solo hace falta refrescar cada segundo en inicio (hace cuánto / cronómetro) y en el cronómetro.
  function tick() {
    checkAlarm();
    if (ui.screen === 'home' || ui.screen === 'chrono') { render(); }
  }

  function onVisibility() {
    if (document.hidden) {
      clearInterval(tickTimer);
      tickTimer = null;
    } else {
      checkAlarm();
      render();
      startTick();
    }
  }

  function startTick() {
    if (!tickTimer) { tickTimer = setInterval(tick, 1000); }
  }

  function init() {
    buildRing();
    $('center').addEventListener('click', onCenterTap);
    $('dial-minus').addEventListener('click', function () { moveDial(-1); });
    $('dial-plus').addEventListener('click', function () { moveDial(1); });
    $('dial-cta').addEventListener('click', nextStep);
    $('dial-chrono').addEventListener('click', startChrono);
    $('chrono-stop').addEventListener('click', stopChrono);
    $('chrono-cancel').addEventListener('click', cancelChrono);
    $('log-delete').addEventListener('click', confirmDelete);
    $('log-keep').addEventListener('click', cancelDelete);
    $('toast-undo').addEventListener('click', onUndo);
    $('alarm-ok').addEventListener('click', ackAlarm);
    $('side-yes').addEventListener('click', function () { confirmSide(true); });
    $('side-switch').addEventListener('click', function () { confirmSide(false); });
    document.addEventListener('rotarydetent', onRotary);
    window.addEventListener('tizenhwkey', onHwKey);
    document.addEventListener('visibilitychange', onVisibility);
    show('home');
    syncAlarm();   // por si se actualizó la app o se perdió la alarma del sistema
    checkAlarm();  // si nos ha abierto la alarma, enseña el aviso
    startTick();
  }

  window.addEventListener('load', init);
}());
