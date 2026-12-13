/*
 * events.js — modelo y almacenamiento de eventos del bebé.
 *
 * Lógica pura (sin DOM) para poder probarla en Node con `node --test`.
 * IMPORTANTE: solo ES5. El motor web del Gear S3 (Tizen 2.3.2–4.0) es antiguo:
 * nada de let/const, arrow functions, template literals, clases ni async.
 *
 * Formato persistido (localStorage, clave STORAGE_KEY):
 *   { "version": 1, "events": [ Event, ... ], "active": { "<type>": startMs } }
 * Event:
 *   { "id": "e<ms>-<n>", "type": "<EVENT_TYPES key>", "start": ms, "end": ms|null, "note": "" }
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'bebelog.v1';
  var SCHEMA_VERSION = 1;
  var MAX_EVENTS = 2000; // el reloj tiene poca memoria: guardamos solo los más recientes

  // Catálogo de tipos. `timed: true` => se inicia y se para (duración).
  // Para añadir un tipo nuevo, sigue la skill .claude/skills/add-event-type.
  var EVENT_TYPES = {
    feed_left:  { label: 'Pecho Izq', short: 'PI', color: '#ff8fab', timed: true },
    feed_right: { label: 'Pecho Der', short: 'PD', color: '#ff5d8f', timed: true },
    bottle:     { label: 'Biberón',   short: 'Bi', color: '#ffd166', timed: false },
    poop:       { label: 'Caca',      short: 'Ca', color: '#a47148', timed: false },
    pee:        { label: 'Pis',       short: 'Pi', color: '#4cc9f0', timed: false },
    bath:       { label: 'Baño',      short: 'Ba', color: '#80ed99', timed: false },
    sleep:      { label: 'Sueño',     short: 'Su', color: '#9d8df1', timed: true },
    medicine:   { label: 'Medicina',  short: 'Me', color: '#f28482', timed: false }
  };

  var idCounter = 0;
  function newId(now) {
    idCounter = (idCounter + 1) % 1000;
    return 'e' + now + '-' + idCounter;
  }

  function emptyState() {
    return { version: SCHEMA_VERSION, events: [], active: {} };
  }

  // Migra/valida datos leídos. Nunca lanza: si algo está corrupto, devuelve un estado válido.
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') { return emptyState(); }
    var state = emptyState();
    var list = raw.events && raw.events.length ? raw.events : [];
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e && EVENT_TYPES[e.type] && typeof e.start === 'number') {
        state.events.push({
          id: e.id || newId(e.start),
          type: e.type,
          start: e.start,
          end: typeof e.end === 'number' ? e.end : null,
          note: e.note || ''
        });
      }
    }
    if (raw.active && typeof raw.active === 'object') {
      for (var t in raw.active) {
        if (raw.active.hasOwnProperty(t) && EVENT_TYPES[t] && typeof raw.active[t] === 'number') {
          state.active[t] = raw.active[t];
        }
      }
    }
    sortEvents(state.events);
    return state;
  }

  function sortEvents(list) {
    list.sort(function (a, b) { return b.start - a.start; }); // más reciente primero
  }

  /**
   * Crea un almacén sobre un backend tipo localStorage ({getItem, setItem}).
   * `clock` es opcional (función que devuelve ms) para poder testear.
   */
  function createStore(backend, clock) {
    var now = clock || function () { return Date.now(); };
    var state = load();

    function load() {
      try {
        var txt = backend.getItem(STORAGE_KEY);
        return txt ? normalize(JSON.parse(txt)) : emptyState();
      } catch (err) {
        return emptyState();
      }
    }

    function save() {
      if (state.events.length > MAX_EVENTS) { state.events.length = MAX_EVENTS; }
      backend.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    // Ojo: un timestamp puede ser 0 en tests, así que no usamos comprobaciones "truthy".
    function isRunning(type) {
      return typeof state.active[type] === 'number';
    }

    function assertType(type) {
      if (!EVENT_TYPES[type]) { throw new Error('Tipo de evento desconocido: ' + type); }
    }

    return {
      // Registra un evento puntual (o lo inicia/para si es de duración). Devuelve el evento afectado.
      tap: function (type) {
        assertType(type);
        if (EVENT_TYPES[type].timed) {
          return isRunning(type) ? this.stop(type) : this.start(type);
        }
        var t = now();
        var ev = { id: newId(t), type: type, start: t, end: null, note: '' };
        state.events.unshift(ev);
        save();
        return ev;
      },
      start: function (type) {
        assertType(type);
        if (!isRunning(type)) {
          state.active[type] = now();
          save();
        }
        return { id: null, type: type, start: state.active[type], end: null, note: '' };
      },
      stop: function (type) {
        assertType(type);
        if (!isRunning(type)) { return null; }
        var begin = state.active[type];
        var ev = { id: newId(begin), type: type, start: begin, end: now(), note: '' };
        delete state.active[type];
        state.events.unshift(ev);
        sortEvents(state.events);
        save();
        return ev;
      },
      // Deshace el último evento registrado (no toca los temporizadores activos).
      undo: function () {
        var ev = state.events.shift() || null;
        if (ev) { save(); }
        return ev;
      },
      remove: function (id) {
        for (var i = 0; i < state.events.length; i++) {
          if (state.events[i].id === id) {
            var ev = state.events.splice(i, 1)[0];
            save();
            return ev;
          }
        }
        return null;
      },
      isActive: function (type) { return isRunning(type); },
      activeSince: function (type) { return isRunning(type) ? state.active[type] : null; },
      list: function (limit) {
        return state.events.slice(0, limit || state.events.length);
      },
      lastOf: function (type) {
        for (var i = 0; i < state.events.length; i++) {
          if (state.events[i].type === type) { return state.events[i]; }
        }
        return null;
      },
      // Último evento cuyo tipo esté en `types` (p. ej. cualquier toma).
      lastOfAny: function (types) {
        for (var i = 0; i < state.events.length; i++) {
          if (types.indexOf(state.events[i].type) !== -1) { return state.events[i]; }
        }
        return null;
      },
      countSince: function (type, sinceMs) {
        var n = 0;
        for (var i = 0; i < state.events.length; i++) {
          var e = state.events[i];
          if (e.start < sinceMs) { break; }
          if (e.type === type) { n++; }
        }
        return n;
      },
      exportJSON: function () { return JSON.stringify(state); },
      clear: function () { state = emptyState(); save(); }
    };
  }

  // "hace 1 h 5 min", "hace 3 min", "ahora"
  function formatAgo(fromMs, nowMs) {
    var mins = Math.floor((nowMs - fromMs) / 60000);
    if (mins < 1) { return 'ahora'; }
    if (mins < 60) { return 'hace ' + mins + ' min'; }
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return 'hace ' + h + ' h' + (m ? ' ' + m + ' min' : '');
  }

  // "12:05"
  function formatClock(ms) {
    var d = new Date(ms);
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  // "05:07" (mm:ss) o "1:05:07"
  function formatDuration(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    var mm = (m < 10 ? '0' : '') + m;
    var ss = (sec < 10 ? '0' : '') + sec;
    return h ? h + ':' + mm + ':' + ss : mm + ':' + ss;
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    EVENT_TYPES: EVENT_TYPES,
    createStore: createStore,
    normalize: normalize,
    formatAgo: formatAgo,
    formatClock: formatClock,
    formatDuration: formatDuration
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.BabyEvents = api;
  }
}(this));
